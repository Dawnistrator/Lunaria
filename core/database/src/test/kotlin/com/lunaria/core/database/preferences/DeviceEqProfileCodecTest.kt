package com.lunaria.core.database.preferences

import com.lunaria.core.model.DeviceEqProfile
import com.lunaria.core.model.EqualizerSettings
import com.lunaria.core.model.ReplayGainMode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class DeviceEqProfileCodecTest {

    @Test
    fun normalizeDeviceKey_trimsAndCollapsesWhitespaceCaseInsensitively() {
        assertEquals(
            "bluetooth (sony wf-1000xm5)",
            DeviceEqProfile.normalizeDeviceKey("  Bluetooth   (Sony  WF-1000XM5) "),
        )
    }

    @Test
    fun encodeAndDecode_roundTripsProfileWithSanitizationAndBandClamping() {
        val original = DeviceEqProfile(
            deviceKey = "bluetooth (sony wf-1000xm5)",
            displayName = "Bluetooth (Sony\tWF-1000XM5)",
            enabled = true,
            presetName = "Harman\nTWS",
            bandGainsDb = listOf(18f, -20f, 3.5f, 0f, -1f, 2f, 4f, 1.5f, -0.5f, 5f),
            preampDb = -16f,
            replayGainMode = ReplayGainMode.TRACK,
        )

        val encoded = LunariaPreferencesDataSource.encodeDeviceEqProfile(original)
        val decoded = LunariaPreferencesDataSource.decodeDeviceEqProfile(encoded)
        assertNotNull(decoded)
        decoded!!

        assertEquals("bluetooth (sony wf-1000xm5)", decoded.deviceKey)
        assertEquals("Bluetooth (Sony WF-1000XM5)", decoded.displayName)
        assertEquals("Harman TWS", decoded.presetName)
        assertEquals(true, decoded.enabled)
        assertEquals(EqualizerSettings.MIN_GAIN_DB, decoded.preampDb, 0.001f)
        assertEquals(ReplayGainMode.TRACK, decoded.replayGainMode)
        assertEquals(EqualizerSettings.MAX_GAIN_DB, decoded.bandGainsDb[0], 0.001f)
        assertEquals(EqualizerSettings.MIN_GAIN_DB, decoded.bandGainsDb[1], 0.001f)
        assertEquals(3.5f, decoded.bandGainsDb[2], 0.001f)
    }

    @Test
    fun decode_rejectsMalformedOrEmptyEntries() {
        assertNull(LunariaPreferencesDataSource.decodeDeviceEqProfile(""))
        assertNull(LunariaPreferencesDataSource.decodeDeviceEqProfile("incomplete\tfields"))
    }
}
