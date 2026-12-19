package com.lunaria.core.audioengine

import com.lunaria.core.model.EqualizerSettings
import com.lunaria.core.model.ParametricFilterType
import com.lunaria.core.model.ReplayGainCalculator
import com.lunaria.core.model.StandardEqFrequenciesHz
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tanh

/**
 * Pure Kotlin 32/64-bit floating-point RBJ Audio EQ Cookbook biquad filter bank,
 * preamp + ReplayGain gain stage, L/R channel balance, mono downmix, and soft limiter.
 * Zero Android dependencies so acoustic math stays fully unit-testable on the JVM.
 */
class BiquadDspEngine {

    private data class BiquadCoeffs(
        val b0: Double,
        val b1: Double,
        val b2: Double,
        val a1: Double,
        val a2: Double,
    )

    private var sampleRateHz: Int = 48_000
    private var channelCount: Int = 2
    private var settings: EqualizerSettings = EqualizerSettings()
    private var bypassed: Boolean = false
    private var trackReplayGainDb: Float? = null
    private var albumReplayGainDb: Float? = null
    private var trackReplayGainPeak: Float? = null
    private var albumReplayGainPeak: Float? = null

    private var activeCoeffs: List<BiquadCoeffs> = emptyList()

    // Delay lines are indexed by a stable slot (graphic band index, then parametric filter index)
    // rather than by position in [activeCoeffs]. A stage keeps its state while other stages turn on
    // or off, so moving one slider never zeroes or reassigns another stage's history mid-stream.
    private var activeSlots: IntArray = IntArray(0)
    private var slotCount: Int = 0
    private var slotWasActive: BooleanArray = BooleanArray(0)
    private var z1: DoubleArray = DoubleArray(0)
    private var z2: DoubleArray = DoubleArray(0)
    private var activeFlag: Boolean = false

    // Gain (preamp + ReplayGain) and the filter-bank mix move toward their targets over a short
    // linear ramp instead of jumping between buffers, which would click. The ramp state is plain
    // fields advanced per frame, so the audio thread never allocates for it. Purist bypass and the
    // first update after configure()/resetState() skip the ramp.
    private var preampLinear: Double = 1.0
    private var currentGain: Double = 1.0
    private var gainStep: Double = 0.0
    private var gainRampFrames: Int = 0
    private var mixTarget: Double = 0.0
    private var currentMix: Double = 0.0
    private var mixStep: Double = 0.0
    private var mixRampFrames: Int = 0
    private var targetActive: Boolean = false
    private var snapNextRebuild: Boolean = true

    fun configure(sampleRateHz: Int, channelCount: Int) {
        val nextChannelCount = channelCount.coerceIn(1, 8)
        if (nextChannelCount != this.channelCount) {
            // The slot-major delay-line layout depends on the channel count; start it fresh.
            z1 = DoubleArray(0)
            z2 = DoubleArray(0)
            slotCount = 0
            slotWasActive = BooleanArray(0)
        }
        this.sampleRateHz = sampleRateHz.coerceAtLeast(8_000)
        this.channelCount = nextChannelCount
        // A new stream format starts a new stream: no ramp, and stages still fading out (sized for
        // the old layout) are dropped. The settings update that follows also applies from sample one.
        snapNextRebuild = true
        rebuildStages()
        snapNextRebuild = true
    }

    fun updateSettings(
        settings: EqualizerSettings,
        bypassed: Boolean,
        trackReplayGainDb: Float? = this.trackReplayGainDb,
        albumReplayGainDb: Float? = this.albumReplayGainDb,
        trackReplayGainPeak: Float? = this.trackReplayGainPeak,
        albumReplayGainPeak: Float? = this.albumReplayGainPeak,
    ) {
        this.settings = settings
        this.bypassed = bypassed
        this.trackReplayGainDb = trackReplayGainDb
        this.albumReplayGainDb = albumReplayGainDb
        this.trackReplayGainPeak = trackReplayGainPeak
        this.albumReplayGainPeak = albumReplayGainPeak
        rebuildStages()
    }

    fun resetState() {
        z1.fill(0.0)
        z2.fill(0.0)
        finishRamps()
        settleFinishedRamps()
        snapNextRebuild = true
    }

    fun isProcessingActive(): Boolean = activeFlag

    fun processInterleavedFloats(samples: FloatArray, frameCount: Int) {
        if (!activeFlag || frameCount <= 0) return

        val chCount = channelCount
        val filterCount = activeCoeffs.size
        val applyMono = settings.monoAudio && chCount == 2
        val bal = settings.channelBalance.coerceIn(-1f, 1f).toDouble()
        val applyBalance = chCount == 2 && abs(bal) >= 0.01
        val leftGain = if (bal > 0.0) (1.0 - bal).coerceIn(0.0, 1.0) else 1.0
        val rightGain = if (bal < 0.0) (1.0 + bal).coerceIn(0.0, 1.0) else 1.0

        for (frame in 0 until frameCount) {
            val baseIdx = frame * chCount
            if (gainRampFrames > 0) {
                gainRampFrames--
                currentGain = if (gainRampFrames == 0) preampLinear else currentGain + gainStep
            }
            if (mixRampFrames > 0) {
                mixRampFrames--
                currentMix = if (mixRampFrames == 0) mixTarget else currentMix + mixStep
            }
            val gain = currentGain
            val applyPreamp = abs(gain - 1.0) >= 1e-4
            val mix = currentMix

            if (chCount == 2 && (applyMono || applyBalance)) {
                var l = samples[baseIdx].toDouble()
                var r = samples[baseIdx + 1].toDouble()
                if (applyMono) {
                    val mid = (l + r) * 0.5
                    l = mid
                    r = mid
                }
                if (applyBalance) {
                    l *= leftGain
                    r *= rightGain
                }
                samples[baseIdx] = processSingleSample(l, 0, filterCount, applyPreamp, gain, mix)
                samples[baseIdx + 1] = processSingleSample(r, 1, filterCount, applyPreamp, gain, mix)
            } else {
                for (ch in 0 until chCount) {
                    val idx = baseIdx + ch
                    samples[idx] = processSingleSample(samples[idx].toDouble(), ch, filterCount, applyPreamp, gain, mix)
                }
            }
        }
        settleFinishedRamps()
    }

    /** Evaluates analytical cascaded magnitude response (dB) at [frequencyHz] for verification/plotting. */
    fun computeMagnitudeResponseDb(frequencyHz: Double): Double {
        if (bypassed || !targetActive) return 0.0
        val omega = (2.0 * PI * frequencyHz) / sampleRateHz
        val cosW = cos(omega)
        val sinW = sin(omega)
        val cos2W = cos(2.0 * omega)
        val sin2W = sin(2.0 * omega)

        var magSq = preampLinear * preampLinear
        // While a disabled filter bank fades out its stages still run, but the target has none.
        val targetCoeffs = if (mixTarget > 0.0) activeCoeffs else emptyList()
        targetCoeffs.forEach { c ->
            val numRe = c.b0 + c.b1 * cosW + c.b2 * cos2W
            val numIm = -(c.b1 * sinW + c.b2 * sin2W)
            val denRe = 1.0 + c.a1 * cosW + c.a2 * cos2W
            val denIm = -(c.a1 * sinW + c.a2 * sin2W)
            val denMagSq = (denRe * denRe + denIm * denIm).coerceAtLeast(1e-24)
            magSq *= (numRe * numRe + numIm * numIm) / denMagSq
        }
        return if (magSq <= 1e-24) -120.0 else 10.0 * kotlin.math.log10(magSq)
    }

    private fun processSingleSample(
        input: Double,
        channel: Int,
        filterCount: Int,
        applyPreamp: Boolean,
        gain: Double,
        mix: Double,
    ): Float {
        val dry = if (applyPreamp) input * gain else input
        var x = dry
        for (f in 0 until filterCount) {
            val c = activeCoeffs[f]
            val stateIdx = activeSlots[f] * channelCount + channel
            val y = c.b0 * x + z1[stateIdx]
            z1[stateIdx] = c.b1 * x - c.a1 * y + z2[stateIdx]
            z2[stateIdx] = c.b2 * x - c.a2 * y
            x = y
        }
        val out = if (filterCount == 0 || mix >= 1.0) x else dry + (x - dry) * mix
        return softLimit(out).toFloat()
    }

    private fun softLimit(x: Double): Double {
        if (!x.isFinite()) return 0.0
        val absX = abs(x)
        if (absX <= LIMITER_THRESHOLD) return x
        val sign = if (x >= 0.0) 1.0 else -1.0
        val excess = absX - LIMITER_THRESHOLD
        val headroom = 1.0 - LIMITER_THRESHOLD
        return sign * (LIMITER_THRESHOLD + headroom * tanh(excess / headroom))
    }

    private fun rebuildStages() {
        val snap = snapNextRebuild
        snapNextRebuild = false

        if (bypassed) {
            // Purist bypass is a hard switch so the very next sample is bit-exact.
            targetActive = false
            activeFlag = false
            preampLinear = 1.0
            mixTarget = 0.0
            dropFilterBank()
            finishRamps()
            return
        }

        val shouldProcess = settings.hasActiveEffects()
        targetActive = shouldProcess
        if (!shouldProcess) {
            preampLinear = 1.0
            mixTarget = 0.0
            if (snap) dropFilterBank()
            scheduleRamps(snap)
            return
        }

        val eqPreamp = if (settings.enabled) settings.preampDb.toDouble() else 0.0
        val rgGain = ReplayGainCalculator.computeEffectiveGainDb(
            mode = settings.replayGainMode,
            trackGainDb = trackReplayGainDb,
            albumGainDb = albumReplayGainDb,
            trackPeak = trackReplayGainPeak,
            albumPeak = albumReplayGainPeak,
            preampDb = settings.replayGainPreampDb,
        )?.toDouble() ?: 0.0
        preampLinear = 10.0.pow((eqPreamp + rgGain).coerceIn(-24.0, 24.0) / 20.0)

        val graphicSlots = StandardEqFrequenciesHz.size
        ensureSlotCapacity(graphicSlots + settings.parametricFilters.size)

        val coeffs = mutableListOf<BiquadCoeffs>()
        val slots = mutableListOf<Int>()
        if (settings.enabled) {
            val bands = settings.normalizedBandGains()
            StandardEqFrequenciesHz.forEachIndexed { index, freqHz ->
                val gain = bands[index].toDouble()
                if (abs(gain) >= MIN_ACTIVE_GAIN_DB &&
                    isRepresentable(ParametricFilterType.PEAKING, freqHz.toDouble())
                ) {
                    coeffs += computeBiquad(
                        type = ParametricFilterType.PEAKING,
                        freqHz = freqHz.toDouble(),
                        gainDb = gain,
                        qFactor = GRAPHIC_BAND_Q,
                    )
                    slots += index
                }
            }
            settings.parametricFilters.forEachIndexed { index, pf ->
                if (pf.enabled &&
                    abs(pf.gainDb) >= MIN_ACTIVE_GAIN_DB &&
                    isRepresentable(pf.type, pf.frequencyHz)
                ) {
                    coeffs += computeBiquad(
                        type = pf.type,
                        freqHz = pf.frequencyHz,
                        gainDb = pf.gainDb,
                        qFactor = pf.qFactor,
                    )
                    slots += graphicSlots + index
                }
            }
        }

        if (coeffs.isEmpty()) {
            // Keep the current stages running so they can fade out; settleFinishedRamps() drops them.
            mixTarget = 0.0
            if (snap) dropFilterBank()
        } else {
            // A slot that was idle starts from silence; a slot that stays active keeps its history.
            val nowActive = BooleanArray(slotCount)
            slots.forEach { nowActive[it] = true }
            for (slot in 0 until slotCount) {
                if (!nowActive[slot] && slotWasActive[slot]) clearSlot(slot)
            }
            slotWasActive = nowActive
            activeCoeffs = coeffs
            activeSlots = slots.toIntArray()
            mixTarget = 1.0
        }
        scheduleRamps(snap)
    }

    private fun scheduleRamps(snap: Boolean) {
        if (snap) {
            finishRamps()
        } else {
            val frames = (sampleRateHz / RAMP_DIVISOR).coerceAtLeast(1)
            if (abs(preampLinear - currentGain) > 1e-9) {
                gainRampFrames = frames
                gainStep = (preampLinear - currentGain) / frames
            } else {
                gainRampFrames = 0
                currentGain = preampLinear
            }
            if (abs(mixTarget - currentMix) > 1e-9) {
                mixRampFrames = frames
                mixStep = (mixTarget - currentMix) / frames
            } else {
                mixRampFrames = 0
                currentMix = mixTarget
            }
        }
        settleFinishedRamps()
    }

    private fun finishRamps() {
        currentGain = preampLinear
        gainRampFrames = 0
        currentMix = mixTarget
        mixRampFrames = 0
    }

    /** Drops a faded-out filter bank and goes idle once nothing is left to ramp. */
    private fun settleFinishedRamps() {
        if (mixRampFrames == 0 && currentMix <= 0.0 && activeCoeffs.isNotEmpty()) dropFilterBank()
        activeFlag = targetActive || gainRampFrames > 0 || mixRampFrames > 0 || activeCoeffs.isNotEmpty() ||
            abs(currentGain - 1.0) >= 1e-4
    }

    private fun dropFilterBank() {
        activeCoeffs = emptyList()
        activeSlots = IntArray(0)
        currentMix = 0.0
        mixRampFrames = 0
        slotWasActive.fill(false)
        z1.fill(0.0)
        z2.fill(0.0)
    }

    /**
     * A peaking or high-shelf stage centred above Nyquist cannot be realised at this sample rate.
     * Clamping it down would move a 16 kHz boost onto the audible top octave of a 22.05 kHz stream
     * and stack several bands on the same clamp frequency, so such stages are skipped instead.
     * A low shelf above Nyquist still affects the whole band, so it keeps the clamp in [computeBiquad].
     */
    private fun isRepresentable(type: ParametricFilterType, freqHz: Double): Boolean =
        type == ParametricFilterType.LOW_SHELF || freqHz <= sampleRateHz * 0.5

    private fun ensureSlotCapacity(requiredSlots: Int) {
        val stateSize = requiredSlots * channelCount
        if (requiredSlots == slotCount && z1.size == stateSize) return
        // Slot-major layout keeps lower slots in place, so graphic bands survive a resize.
        val keep = minOf(z1.size, stateSize)
        z1 = z1.copyOf(stateSize).also { it.fill(0.0, keep, stateSize) }
        z2 = z2.copyOf(stateSize).also { it.fill(0.0, keep, stateSize) }
        slotWasActive = slotWasActive.copyOf(requiredSlots)
        slotCount = requiredSlots
    }

    private fun clearSlot(slot: Int) {
        val from = slot * channelCount
        z1.fill(0.0, from, from + channelCount)
        z2.fill(0.0, from, from + channelCount)
    }

    private fun computeBiquad(
        type: ParametricFilterType,
        freqHz: Double,
        gainDb: Double,
        qFactor: Double,
    ): BiquadCoeffs {
        val maxFreq = sampleRateHz * 0.45
        val clampedFreq = freqHz.coerceIn(15.0, maxFreq.coerceAtLeast(20.0))
        val clampedGain = gainDb.coerceIn(-24.0, 24.0)
        val q = qFactor.coerceIn(0.1, 24.0)

        val omega = (2.0 * PI * clampedFreq) / sampleRateHz
        val sinW = sin(omega)
        val cosW = cos(omega)
        val a = 10.0.pow(clampedGain / 40.0)
        val alpha = sinW / (2.0 * q)

        val b0: Double
        val b1: Double
        val b2: Double
        val a0: Double
        val a1: Double
        val a2: Double

        when (type) {
            ParametricFilterType.PEAKING -> {
                b0 = 1.0 + alpha * a
                b1 = -2.0 * cosW
                b2 = 1.0 - alpha * a
                a0 = 1.0 + alpha / a
                a1 = -2.0 * cosW
                a2 = 1.0 - alpha / a
            }

            ParametricFilterType.LOW_SHELF -> {
                val twoSqrtAAlpha = 2.0 * sqrt(a) * alpha
                b0 = a * ((a + 1.0) - (a - 1.0) * cosW + twoSqrtAAlpha)
                b1 = 2.0 * a * ((a - 1.0) - (a + 1.0) * cosW)
                b2 = a * ((a + 1.0) - (a - 1.0) * cosW - twoSqrtAAlpha)
                a0 = (a + 1.0) + (a - 1.0) * cosW + twoSqrtAAlpha
                a1 = -2.0 * ((a - 1.0) + (a + 1.0) * cosW)
                a2 = (a + 1.0) + (a - 1.0) * cosW - twoSqrtAAlpha
            }

            ParametricFilterType.HIGH_SHELF -> {
                val twoSqrtAAlpha = 2.0 * sqrt(a) * alpha
                b0 = a * ((a + 1.0) + (a - 1.0) * cosW + twoSqrtAAlpha)
                b1 = -2.0 * a * ((a - 1.0) + (a + 1.0) * cosW)
                b2 = a * ((a + 1.0) + (a - 1.0) * cosW - twoSqrtAAlpha)
                a0 = (a + 1.0) - (a - 1.0) * cosW + twoSqrtAAlpha
                a1 = 2.0 * ((a - 1.0) - (a + 1.0) * cosW)
                a2 = (a + 1.0) - (a - 1.0) * cosW - twoSqrtAAlpha
            }
        }

        val invA0 = 1.0 / a0.coerceAtLeast(1e-12)
        return BiquadCoeffs(
            b0 = b0 * invA0,
            b1 = b1 * invA0,
            b2 = b2 * invA0,
            a1 = a1 * invA0,
            a2 = a2 * invA0,
        )
    }

    private companion object {
        const val GRAPHIC_BAND_Q = 1.41
        const val MIN_ACTIVE_GAIN_DB = 0.05
        const val LIMITER_THRESHOLD = 0.95

        // sampleRate / 100 frames = 10 ms gain and mix ramps.
        const val RAMP_DIVISOR = 100
    }
}
