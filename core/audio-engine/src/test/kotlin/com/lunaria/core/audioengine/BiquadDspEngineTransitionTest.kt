package com.lunaria.core.audioengine

import com.lunaria.core.model.EqualizerSettings
import com.lunaria.core.model.ParametricFilter
import com.lunaria.core.model.ParametricFilterType
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.sin
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Covers live parameter changes and unusual sample rates: cases where the set of active
 * biquad stages changes mid-stream, and graphic bands that sit above the stream's Nyquist limit.
 */
class BiquadDspEngineTransitionTest {

    private fun gains(vararg pairs: Pair<Int, Float>): List<Float> =
        List(10) { index -> pairs.firstOrNull { it.first == index }?.second ?: 0f }

    private fun sineBlock(startFrame: Int, frames: Int, freqHz: Double, sampleRate: Int, amp: Double): FloatArray {
        val out = FloatArray(frames * 2)
        for (i in 0 until frames) {
            val s = (amp * sin(2.0 * PI * freqHz * (startFrame + i) / sampleRate)).toFloat()
            out[i * 2] = s
            out[i * 2 + 1] = s
        }
        return out
    }

    /**
     * Runs [before] for a settling period, switches to [after], and returns the largest sample
     * difference against an engine that ran [after] from the start. A filter bank that keeps each
     * stage's delay line through the switch stays close to the reference; one that zeroes or
     * reassigns delay lines produces a transient (an audible click).
     */
    private fun maxDeviationAfterSwitch(
        before: EqualizerSettings,
        after: EqualizerSettings,
        freqHz: Double = 50.0,
    ): Double {
        val sampleRate = 48_000
        val settleFrames = 9_600
        val checkFrames = 960

        val switched = BiquadDspEngine().apply {
            configure(sampleRate, 2)
            updateSettings(before, bypassed = false)
        }
        val reference = BiquadDspEngine().apply {
            configure(sampleRate, 2)
            updateSettings(after, bypassed = false)
        }

        switched.processInterleavedFloats(sineBlock(0, settleFrames, freqHz, sampleRate, 0.3), settleFrames)
        reference.processInterleavedFloats(sineBlock(0, settleFrames, freqHz, sampleRate, 0.3), settleFrames)

        switched.updateSettings(after, bypassed = false)

        val a = sineBlock(settleFrames, checkFrames, freqHz, sampleRate, 0.3)
        val b = a.copyOf()
        switched.processInterleavedFloats(a, checkFrames)
        reference.processInterleavedFloats(b, checkFrames)

        var maxDiff = 0.0
        for (i in a.indices) maxDiff = max(maxDiff, abs((a[i] - b[i]).toDouble()))
        return maxDiff
    }

    @Test
    fun activatingAnUnrelatedBandKeepsExistingFilterStateContinuous() {
        // Dragging the 16 kHz slider off 0 dB must not disturb the settled +9 dB 31 Hz stage.
        val before = EqualizerSettings(enabled = true, bandGainsDb = gains(0 to 9f))
        val after = EqualizerSettings(enabled = true, bandGainsDb = gains(0 to 9f, 9 to 0.5f))

        val deviation = maxDeviationAfterSwitch(before, after)

        assertTrue("Stage activation caused a transient of $deviation", deviation < 0.01)
    }

    @Test
    fun deactivatingABandKeepsRemainingFilterStateContinuous() {
        // Returning the 31 Hz slider to 0 dB must not hand its delay line to the 62 Hz stage.
        val before = EqualizerSettings(enabled = true, bandGainsDb = gains(0 to 0.5f, 1 to 9f))
        val after = EqualizerSettings(enabled = true, bandGainsDb = gains(1 to 9f))

        val deviation = maxDeviationAfterSwitch(before, after)

        assertTrue("Stage deactivation caused a transient of $deviation", deviation < 0.02)
    }

    @Test
    fun parametricFilterChangeKeepsGraphicBandStateContinuous() {
        val graphic = gains(0 to 9f)
        val before = EqualizerSettings(enabled = true, bandGainsDb = graphic)
        val after = EqualizerSettings(
            enabled = true,
            bandGainsDb = graphic,
            parametricFilters = listOf(ParametricFilter(frequencyHz = 12_000.0, gainDb = 0.5, qFactor = 1.0)),
        )

        val deviation = maxDeviationAfterSwitch(before, after)

        assertTrue("Parametric stage activation caused a transient of $deviation", deviation < 0.01)
    }

    @Test
    fun bandAboveNyquistAt22kHzDoesNotBoostTheAudibleTopOctave() {
        // At 22.05 kHz the 16 kHz band cannot exist; it must not be folded onto ~9.9 kHz.
        val engine = BiquadDspEngine()
        engine.configure(sampleRateHz = 22_050, channelCount = 2)
        engine.updateSettings(EqualizerSettings(enabled = true, bandGainsDb = gains(9 to 12f)), bypassed = false)

        assertEquals(0.0, engine.computeMagnitudeResponseDb(9_922.0), 0.5)
        assertEquals(0.0, engine.computeMagnitudeResponseDb(6_000.0), 0.5)
    }

    @Test
    fun bandsAboveNyquistAt16kHzDoNotStackOnTheClampFrequency() {
        // At 16 kHz both the 8 kHz and 16 kHz bands used to clamp to 7.2 kHz and add up.
        val engine = BiquadDspEngine()
        engine.configure(sampleRateHz = 16_000, channelCount = 2)
        engine.updateSettings(
            EqualizerSettings(enabled = true, bandGainsDb = gains(8 to 6f, 9 to 6f)),
            bypassed = false,
        )

        assertEquals(6.0, engine.computeMagnitudeResponseDb(7_200.0), 0.5)
    }

    @Test
    fun highShelfAboveNyquistIsSkippedButLowShelfStillApplies() {
        val engine = BiquadDspEngine()
        engine.configure(sampleRateHz = 22_050, channelCount = 2)
        engine.updateSettings(
            EqualizerSettings(
                enabled = true,
                parametricFilters = listOf(
                    ParametricFilter(15_000.0, 6.0, 0.7, ParametricFilterType.HIGH_SHELF),
                    ParametricFilter(14_000.0, 4.0, 1.0, ParametricFilterType.PEAKING),
                ),
            ),
            bypassed = false,
        )
        assertEquals(0.0, engine.computeMagnitudeResponseDb(9_000.0), 0.5)

        engine.updateSettings(
            EqualizerSettings(
                enabled = true,
                parametricFilters = listOf(ParametricFilter(15_000.0, -6.0, 0.7, ParametricFilterType.LOW_SHELF)),
            ),
            bypassed = false,
        )
        assertTrue(engine.computeMagnitudeResponseDb(1_000.0) < -5.0)
    }

    @Test
    fun bandsBelowNyquistKeepTheirResponseAtCommonRates() {
        listOf(32_000, 44_100, 48_000, 96_000, 192_000, 384_000).forEach { rate ->
            val engine = BiquadDspEngine()
            engine.configure(sampleRateHz = rate, channelCount = 2)
            engine.updateSettings(
                EqualizerSettings(enabled = true, bandGainsDb = gains(0 to 6f, 5 to -6f, 9 to 6f)),
                bypassed = false,
            )
            assertEquals("31 Hz @ $rate", 6.0, engine.computeMagnitudeResponseDb(31.0), 0.6)
            assertEquals("1 kHz @ $rate", -6.0, engine.computeMagnitudeResponseDb(1_000.0), 0.6)
            val probe = if (rate == 32_000) 14_400.0 else 16_000.0
            assertEquals("16 kHz @ $rate", 6.0, engine.computeMagnitudeResponseDb(probe), 0.6)
        }
    }

    @Test
    fun channelCountChangeWithActiveStagesProcessesEveryChannel() {
        val engine = BiquadDspEngine()
        val settings = EqualizerSettings(enabled = true, bandGainsDb = gains(0 to 6f, 9 to 3f))
        engine.configure(sampleRateHz = 48_000, channelCount = 2)
        engine.updateSettings(settings, bypassed = false)
        engine.processInterleavedFloats(sineBlock(0, 256, 1_000.0, 48_000, 0.5), 256)

        engine.configure(sampleRateHz = 44_100, channelCount = 6)
        val frames = 128
        val block = FloatArray(frames * 6) { 0.25f }
        engine.processInterleavedFloats(block, frames)

        block.forEach { assertTrue(it.isFinite() && abs(it) <= 1f) }
        // All six channels start from the same state, so they must produce identical output.
        for (frame in 0 until frames) {
            for (ch in 1 until 6) assertEquals(block[frame * 6], block[frame * 6 + ch], 1e-7f)
        }
    }

    @Test
    fun channelCountChangeWhileFilterBankFadesOutIsSafe() {
        val engine = BiquadDspEngine()
        engine.configure(sampleRateHz = 48_000, channelCount = 2)
        engine.updateSettings(EqualizerSettings(enabled = true, bandGainsDb = gains(0 to 6f, 9 to 3f)), bypassed = false)
        engine.processInterleavedFloats(sineBlock(0, 256, 1_000.0, 48_000, 0.5), 256)
        // Disabling starts a fade-out that keeps the old stages running for a few milliseconds.
        engine.updateSettings(EqualizerSettings(enabled = false), bypassed = false)
        engine.processInterleavedFloats(sineBlock(256, 16, 1_000.0, 48_000, 0.5), 16)

        engine.configure(sampleRateHz = 44_100, channelCount = 6)
        val block = FloatArray(64 * 6) { 0.25f }
        engine.processInterleavedFloats(block, 64)

        assertEquals(false, engine.isProcessingActive())
        block.forEach { assertEquals(0.25f, it, 0f) }
    }

    @Test
    fun fastSliderSweepStaysFiniteAndBounded() {
        val engine = BiquadDspEngine()
        engine.configure(sampleRateHz = 44_100, channelCount = 2)
        var frame = 0
        // 400 updates, one per 64-frame block, sweeping a band across the full range and back.
        for (step in 0 until 400) {
            val db = -12f + (step % 49) * 0.5f
            engine.updateSettings(
                EqualizerSettings(enabled = true, preampDb = -3f, bandGainsDb = gains(2 to db, 7 to -db)),
                bypassed = step % 97 == 0,
            )
            val block = sineBlock(frame, 64, 440.0, 44_100, 0.9)
            engine.processInterleavedFloats(block, 64)
            block.forEach { s ->
                assertTrue("non-finite sample at step $step", s.isFinite())
                assertTrue("sample $s exceeded full scale at step $step", abs(s) <= 1f)
            }
            frame += 64
        }
    }
}
