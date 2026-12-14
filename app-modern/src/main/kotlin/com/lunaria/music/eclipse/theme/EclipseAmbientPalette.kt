package com.lunaria.music.eclipse.theme

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.util.Size
import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color
import com.lunaria.core.model.Track
import com.materialkolor.contrast.Contrast
import com.materialkolor.hct.Hct
import com.materialkolor.quantize.QuantizerCelebi
import com.materialkolor.score.Score
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

const val EclipseDefaultSeedArgb: Int = 0xFF32428A.toInt()
const val EclipseCanvasArgb: Int = 0xFF07090F.toInt()

private const val QuantizerMaxColors = 128

/** Dark Glass & Ambient Art palette tokens derived from album artwork via HCT. */
@Immutable
data class EclipseColors(
    val canvas: Color,
    val ambientPrimary: Color,
    val ambientSecondary: Color,
    val glassSurface: Color,
    val glassElevated: Color,
    val glassBorderTop: Color,
    val glassBorderBottom: Color,
    val textPrimary: Color,
    val textSecondary: Color,
    val textMuted: Color,
    val accent: Color,
    val accentFill: Color,
    val onAccentFill: Color,
    val errorSurface: Color,
    val errorText: Color,
)

fun extractEclipseSeedFromPixels(
    pixels: IntArray,
    fallbackSeedArgb: Int = EclipseDefaultSeedArgb,
): Int {
    if (pixels.isEmpty()) return fallbackSeedArgb
    val quantized = QuantizerCelebi.quantize(pixels, QuantizerMaxColors)
    val ranked = Score.score(quantized, 1, fallbackSeedArgb, true)
    return ranked.firstOrNull() ?: fallbackSeedArgb
}

fun buildEclipseColorsFromSeed(seedArgb: Int = EclipseDefaultSeedArgb): EclipseColors {
    val seedHct = Hct.fromInt(seedArgb)
    val baseHue = seedHct.hue
    val baseChroma = seedHct.chroma

    val ambientPrimaryArgb = Hct.from(
        baseHue,
        baseChroma.coerceIn(26.0, 48.0),
        22.0,
    ).toInt()
    val ambientSecondaryArgb = Hct.from(
        (baseHue + 28.0) % 360.0,
        baseChroma.coerceIn(18.0, 36.0),
        15.0,
    ).toInt()
    val accentArgb = Hct.from(
        baseHue,
        baseChroma.coerceIn(36.0, 58.0),
        78.0,
    ).toInt()
    val accentFillArgb = Hct.from(
        baseHue,
        baseChroma.coerceIn(34.0, 52.0),
        36.0,
    ).toInt()

    return EclipseColors(
        canvas = Color(EclipseCanvasArgb),
        ambientPrimary = Color(ambientPrimaryArgb),
        ambientSecondary = Color(ambientSecondaryArgb),
        glassSurface = Color(0xB8101422),
        glassElevated = Color(0xEB131829),
        glassBorderTop = Color.White.copy(alpha = 0.14f),
        glassBorderBottom = Color.White.copy(alpha = 0.04f),
        textPrimary = Color(0xFFF5F7FC),
        textSecondary = Color(0xFFB6BFD9),
        textMuted = Color(0xFF8E98B8),
        accent = Color(accentArgb),
        accentFill = Color(accentFillArgb),
        onAccentFill = Color(0xFFF5F7FC),
        errorSurface = Color(0xCC2E1621),
        errorText = Color(0xFFFFB4C2),
    )
}

fun eclipseContrastRatio(foregroundArgb: Int, backgroundArgb: Int): Double =
    Contrast.ratioOfTones(Hct.fromInt(foregroundArgb).tone, Hct.fromInt(backgroundArgb).tone)

suspend fun extractEclipseColorsFromArtwork(
    context: Context,
    track: Track?,
): EclipseColors = withContext(Dispatchers.IO) {
    if (track == null) return@withContext buildEclipseColorsFromSeed(EclipseDefaultSeedArgb)
    val bitmap = loadSampledTrackBitmap(context, track) ?: return@withContext buildEclipseColorsFromSeed(EclipseDefaultSeedArgb)
    try {
        val seed = extractSeedFromBitmap(bitmap)
        buildEclipseColorsFromSeed(seed)
    } finally {
        if (!bitmap.isRecycled) bitmap.recycle()
    }
}

private fun extractSeedFromBitmap(
    bitmap: Bitmap,
    maxDimension: Int = 96,
): Int {
    if (bitmap.width <= 0 || bitmap.height <= 0) return EclipseDefaultSeedArgb
    var working = bitmap
    val temporaries = mutableListOf<Bitmap>()
    return try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && working.config == Bitmap.Config.HARDWARE) {
            val software = working.copy(Bitmap.Config.ARGB_8888, false) ?: return EclipseDefaultSeedArgb
            temporaries += software
            working = software
        }
        val largest = maxOf(working.width, working.height)
        if (largest > maxDimension) {
            val ratio = maxDimension.toFloat() / largest
            val scaled = Bitmap.createScaledBitmap(
                working,
                (working.width * ratio).toInt().coerceAtLeast(1),
                (working.height * ratio).toInt().coerceAtLeast(1),
                true,
            )
            if (scaled !== working) temporaries += scaled
            working = scaled
        }
        val pixels = IntArray(working.width * working.height)
        working.getPixels(pixels, 0, working.width, 0, 0, working.width, working.height)
        extractEclipseSeedFromPixels(pixels, EclipseDefaultSeedArgb)
    } finally {
        temporaries.forEach { if (!it.isRecycled) it.recycle() }
    }
}

private fun loadSampledTrackBitmap(context: Context, track: Track): Bitmap? {
    val resolver = context.contentResolver
    val maxDimension = 96

    track.artworkUri?.let { raw ->
        runCatching {
            val uri = Uri.parse(raw)
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
            if (bounds.outWidth > 0 && bounds.outHeight > 0) {
                var sample = 1
                val largest = maxOf(bounds.outWidth, bounds.outHeight)
                while (largest / sample > maxDimension * 2) sample *= 2
                val opts = BitmapFactory.Options().apply {
                    inSampleSize = sample
                    inPreferredConfig = Bitmap.Config.ARGB_8888
                }
                resolver.openInputStream(uri)?.use { stream ->
                    return BitmapFactory.decodeStream(stream, null, opts)
                }
            }
        }
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        return runCatching {
            resolver.loadThumbnail(Uri.parse(track.contentUri), Size(maxDimension, maxDimension), null)
        }.getOrNull()
    }
    return null
}
