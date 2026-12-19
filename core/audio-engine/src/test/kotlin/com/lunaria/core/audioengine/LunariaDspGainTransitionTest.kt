package com.lunaria.core.audioengine

import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessingPipeline
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.util.UnstableApi
import com.google.common.collect.ImmutableList
import com.lunaria.core.model.BuiltInEqPresets
import com.lunaria.core.model.EqualizerSettings
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Settings changes arrive between audio buffers through [LunariaDspConfigStore], exactly as the
 * Equalizer screens send them. These tests look for steps in the output waveform at that boundary.
 */
@UnstableApi
class LunariaDspGainTransitionTest {

    private val sampleRate = 48_000
    private val bufferFrames = 480
    private val toneHz = 1_000.0
    private val amp = 0.5

    // 480 frames is ten 1 kHz periods, so every buffer starts at the same phase. A cosine puts each
    // boundary on the waveform peak, where an instant gain change shows up as the largest jump.
    private fun tone(frame: Int): Float = (amp * cos(2.0 * PI * toneHz * frame / sampleRate)).toFloat()

    /** Largest sample-to-sample change a clean 0.5 amplitude 1 kHz tone can have, before any gain. */
    private val naturalStep = 2.0 * PI * toneHz / sampleRate * amp

    private class Harness(val store: LunariaDspConfigStore, val pipeline: AudioProcessingPipeline) {
        var frame = 0
        var previousLeft: Float? = null
    }

    private fun harness(initial: EqualizerSettings, bypassed: Boolean = false): Harness {
        val store = LunariaDspConfigStore()
        store.updateAll(settings = initial, bypassed = bypassed)
        val pipeline = AudioProcessingPipeline(ImmutableList.of<AudioProcessor>(LunariaDspAudioProcessor(store)))
        pipeline.configure(AudioProcessor.AudioFormat(sampleRate, 2, C.ENCODING_PCM_FLOAT))
        pipeline.flush()
        return Harness(store, pipeline)
    }

    /** Pushes [buffers] float buffers through the pipeline and returns the largest left-channel step. */
    private fun Harness.run(buffers: Int): Pair<Double, FloatArray> {
        var maxStep = 0.0
        val out = ArrayList<Float>()
        repeat(buffers) {
            val input = ByteBuffer.allocateDirect(bufferFrames * 2 * 4).order(ByteOrder.nativeOrder())
            for (i in 0 until bufferFrames) {
                val s = tone(frame + i)
                input.putFloat(s)
                input.putFloat(s)
            }
            input.flip()
            frame += bufferFrames
            pipeline.queueInput(input)
            val output = pipeline.output.order(ByteOrder.nativeOrder())
            while (output.remaining() >= 8) {
                val left = output.float
                output.float
                previousLeft?.let { maxStep = max(maxStep, abs((left - it).toDouble())) }
                previousLeft = left
                out += left
            }
        }
        return maxStep to out.toFloatArray()
    }

    private fun assertNoStep(label: String, change: Harness.() -> Unit, initial: EqualizerSettings) {
        val h = harness(initial)
        val (steadyBefore, _) = h.run(buffers = 10)
        h.change()
        // The ramp lasts 480 frames, one buffer; measure it plus the buffer after.
        val (transitionStep, _) = h.run(buffers = 2)
        val (steadyAfter, _) = h.run(buffers = 4)
        // A clean change only moves between the two steady slopes; a step adds a jump on top.
        val limit = maxOf(steadyBefore, steadyAfter, naturalStep) * 1.15
        assertTrue(
            "$label: step at buffer boundary $transitionStep vs steady $steadyBefore/$steadyAfter (limit $limit)",
            transitionStep <= limit,
        )
    }

    @Test
    fun enablingEqWithNegativePreampHasNoStep() = assertNoStep(
        label = "enable EQ, preamp -6 dB",
        initial = EqualizerSettings(enabled = false, preampDb = -6f),
        change = { store.updateEqualizerSettings { it.copy(enabled = true) } },
    )

    @Test
    fun disablingEqWithNegativePreampHasNoStep() = assertNoStep(
        label = "disable EQ, preamp -6 dB",
        initial = EqualizerSettings(enabled = true, preampDb = -6f),
        change = { store.updateEqualizerSettings { it.copy(enabled = false) } },
    )

    @Test
    fun applyingPresetFromOffHasNoStep() {
        val preset = BuiltInEqPresets.first { it.name == "Vocal" }
        assertNoStep(
            label = "apply Vocal preset",
            initial = EqualizerSettings(enabled = false),
            change = {
                store.updateEqualizerSettings {
                    it.copy(enabled = true, preampDb = preset.preampDb, bandGainsDb = preset.bandGainsDb)
                }
            },
        )
    }

    @Test
    fun turningPresetOffHasNoStep() {
        val preset = BuiltInEqPresets.first { it.name == "Vocal" }
        assertNoStep(
            label = "turn Vocal preset off",
            initial = EqualizerSettings(enabled = true, preampDb = preset.preampDb, bandGainsDb = preset.bandGainsDb),
            change = { store.updateEqualizerSettings { it.copy(enabled = false) } },
        )
    }

    @Test
    fun largePreampJumpHasNoStep() = assertNoStep(
        label = "preamp 0 -> -12 dB",
        initial = EqualizerSettings(enabled = true, preampDb = 0f, bandGainsDb = List(10) { if (it == 5) 3f else 0f }),
        change = { store.updateEqualizerSettings { it.copy(preampDb = -12f) } },
    )

    @Test
    fun gainSettlesToTargetWithinOneBuffer() {
        val h = harness(EqualizerSettings(enabled = false, preampDb = -6f))
        h.run(buffers = 4)
        h.store.updateEqualizerSettings { it.copy(enabled = true) }
        h.run(buffers = 1)
        val (_, settled) = h.run(buffers = 2)
        val peak = settled.maxOf { abs(it) }
        assertEquals(amp * 0.501, peak.toDouble(), 0.01)
    }

    @Test
    fun streamStartAppliesSettingsFromTheFirstSample() {
        val h = harness(EqualizerSettings(enabled = true, preampDb = -6f))
        val (_, first) = h.run(buffers = 1)
        // Frame 0 is the positive peak; it must already be at -6 dB.
        assertEquals(amp * 0.501, first[0].toDouble(), 0.005)
    }

    @Test
    fun puristBypassStaysBitExactImmediately() {
        val h = harness(EqualizerSettings(enabled = true, preampDb = -6f, bandGainsDb = List(10) { 4f }))
        h.run(buffers = 4)
        h.store.updateBypassed(true)
        val start = h.frame
        val (_, out) = h.run(buffers = 1)
        out.forEachIndexed { i, s ->
            val expected = tone(start + i)
            assertEquals("bypass sample $i", expected, s, 0f)
        }
    }
}
