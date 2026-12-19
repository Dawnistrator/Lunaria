package com.lunaria.core.audioengine

import com.lunaria.core.model.DeviceEqProfile
import com.lunaria.core.model.EqualizerSettings
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Deterministic route sequences for per-device EQ recall. */
class DeviceEqRouteSwitcherTest {

    private val buds = DeviceEqProfile(
        deviceKey = "bluetooth (buds pro)",
        displayName = "Bluetooth (Buds Pro)",
        enabled = true,
        presetName = "Bass Boost",
        bandGainsDb = listOf(5f, 4.5f, 3f, 1.5f, 0f, 0f, 0f, 0f, 0f, 0f),
        preampDb = -3f,
    )
    private val speaker = buds.copy(
        deviceKey = "device speaker",
        displayName = "Device Speaker",
        presetName = "Flat",
        bandGainsDb = List(10) { 0f },
        preampDb = 0f,
    )

    @Test
    fun savedOutputIsRecalledOncePerConnection() {
        val switcher = DeviceEqRouteSwitcher()
        val profiles = mapOf(buds.deviceKey to buds)

        assertEquals(buds, switcher.onRouteChanged("Bluetooth (Buds Pro)", profiles))
        // Capability updates on the same output (codec, sample rate) must not undo the user's edits.
        assertNull(switcher.onRouteChanged("Bluetooth  (Buds Pro) ", profiles))
    }

    @Test
    fun unsavedOutputKeepsTheRunningEqAndReconnectRecallsAgain() {
        val switcher = DeviceEqRouteSwitcher()
        val profiles = mapOf(buds.deviceKey to buds)

        assertEquals(buds, switcher.onRouteChanged("Bluetooth (Buds Pro)", profiles))
        // Documented contract: no saved profile for the speaker means the running EQ stays.
        assertNull(switcher.onRouteChanged("Device Speaker", profiles))
        assertEquals(buds, switcher.onRouteChanged("Bluetooth (Buds Pro)", profiles))
    }

    @Test
    fun savingTheSpeakerGivesItItsOwnSound() {
        val switcher = DeviceEqRouteSwitcher()
        val profiles = mapOf(buds.deviceKey to buds, speaker.deviceKey to speaker)

        assertEquals(buds, switcher.onRouteChanged("Bluetooth (Buds Pro)", profiles))
        assertEquals(speaker, switcher.onRouteChanged("Device Speaker", profiles))
    }

    @Test
    fun placeholderRouteIsIgnoredAndDoesNotResetTheCurrentOutput() {
        val switcher = DeviceEqRouteSwitcher()
        val profiles = mapOf(buds.deviceKey to buds)

        assertNull(switcher.onRouteChanged("Detecting audio output…", profiles))
        assertEquals(buds, switcher.onRouteChanged("Bluetooth (Buds Pro)", profiles))
        assertNull(switcher.onRouteChanged("Detecting audio output…", profiles))
        assertNull(switcher.onRouteChanged("Bluetooth (Buds Pro)", profiles))
    }

    @Test
    fun recallKeepsValuesAProfileDoesNotStore() {
        val running = EqualizerSettings(
            enabled = false,
            channelBalance = -0.25f,
            monoAudio = true,
            crossfadeDurationSec = 4,
            replayGainPreampDb = 2f,
        )
        val recalled = buds.applyTo(running)

        assertEquals(true, recalled.enabled)
        assertEquals("Bass Boost", recalled.activePresetName)
        assertEquals(buds.bandGainsDb, recalled.bandGainsDb)
        assertEquals(-3f, recalled.preampDb, 0f)
        assertEquals(-0.25f, recalled.channelBalance, 0f)
        assertEquals(true, recalled.monoAudio)
        assertEquals(4, recalled.crossfadeDurationSec)
        assertEquals(2f, recalled.replayGainPreampDb, 0f)
    }
}
