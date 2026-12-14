package com.lunaria.music.eclipse

import androidx.compose.ui.graphics.toArgb
import com.lunaria.music.eclipse.theme.EclipseCanvasArgb
import com.lunaria.music.eclipse.theme.EclipseDefaultSeedArgb
import com.lunaria.music.eclipse.theme.buildEclipseColorsFromSeed
import com.lunaria.music.eclipse.theme.eclipseContrastRatio
import com.lunaria.music.eclipse.theme.extractEclipseSeedFromPixels
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class EclipseAmbientPaletteTest {

    @Test
    fun extractSeed_fallsBackForEmptyAndFlatBlackPixels() {
        assertEquals(EclipseDefaultSeedArgb, extractEclipseSeedFromPixels(IntArray(0)))
        val flatBlack = IntArray(64) { 0xFF000000.toInt() }
        assertEquals(EclipseDefaultSeedArgb, extractEclipseSeedFromPixels(flatBlack))
    }

    @Test
    fun extractSeed_detectsDominantSaturatedArtworkColor() {
        val warmAmber = 0xFFE68A00.toInt()
        val pixels = IntArray(64) { warmAmber }
        val extracted = extractEclipseSeedFromPixels(pixels)
        assertEquals(warmAmber, extracted)
    }

    @Test
    fun buildColors_maintainsWcagAaContrastAcrossDiverseHues() {
        val seeds = listOf(
            0xFFC62828.toInt(), // crimson
            0xFFFF8F00.toInt(), // amber
            0xFF2E7D32.toInt(), // emerald
            0xFF00838F.toInt(), // cyan
            0xFF32428A.toInt(), // lunar indigo
            0xFFAD1457.toInt(), // magenta
        )

        seeds.forEach { seed ->
            val palette = buildEclipseColorsFromSeed(seed)
            val accentVsCanvas = eclipseContrastRatio(palette.accent.toArgb(), EclipseCanvasArgb)
            val onFillVsFill = eclipseContrastRatio(
                palette.onAccentFill.toArgb(),
                palette.accentFill.toArgb(),
            )
            assertTrue("Accent contrast too low for seed $seed: $accentVsCanvas", accentVsCanvas >= 7.0)
            assertTrue("Button fill contrast too low for seed $seed: $onFillVsFill", onFillVsFill >= 4.5)
        }
    }
}
