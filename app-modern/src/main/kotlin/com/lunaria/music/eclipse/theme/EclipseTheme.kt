package com.lunaria.music.eclipse.theme

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.lunaria.music.eclipse.R

val EclipseMonoFamily = FontFamily(
    Font(R.font.jetbrains_mono_regular, FontWeight.Normal),
    Font(R.font.jetbrains_mono_medium, FontWeight.Medium),
    Font(R.font.jetbrains_mono_semibold, FontWeight.SemiBold),
)

@Immutable
data class EclipseTypography(
    val displayTitle: TextStyle = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 28.sp,
        lineHeight = 34.sp,
        letterSpacing = (-0.5).sp,
    ),
    val screenTitle: TextStyle = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 22.sp,
        lineHeight = 28.sp,
        letterSpacing = (-0.3).sp,
    ),
    val sectionTitle: TextStyle = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 17.sp,
        lineHeight = 22.sp,
        letterSpacing = (-0.1).sp,
    ),
    val cardTitle: TextStyle = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 15.sp,
        lineHeight = 20.sp,
    ),
    val body: TextStyle = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    val caption: TextStyle = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 16.sp,
    ),
    val monoBadge: TextStyle = TextStyle(
        fontFamily = EclipseMonoFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 11.sp,
        lineHeight = 14.sp,
        fontFeatureSettings = "tnum",
    ),
    val monoReadout: TextStyle = TextStyle(
        fontFamily = EclipseMonoFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 16.sp,
        fontFeatureSettings = "tnum",
    ),
    val lyricActive: TextStyle = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
        lineHeight = 28.sp,
        letterSpacing = (-0.2).sp,
    ),
    val lyricIdle: TextStyle = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 16.sp,
        lineHeight = 24.sp,
    ),
)

val LocalEclipseColors = staticCompositionLocalOf { buildEclipseColorsFromSeed() }
val LocalEclipseTypography = staticCompositionLocalOf { EclipseTypography() }
val LocalEclipseContentColor = staticCompositionLocalOf { Color(0xFFF5F7FC) }
val LocalEclipseTextStyle = staticCompositionLocalOf { EclipseTypography().body }

object Eclipse {
    val colors: EclipseColors
        @Composable
        @ReadOnlyComposable
        get() = LocalEclipseColors.current

    val type: EclipseTypography
        @Composable
        @ReadOnlyComposable
        get() = LocalEclipseTypography.current
}

/** Custom non-Material theme root animating ambient artwork hues cleanly across transitions. */
@Composable
fun EclipseTheme(
    targetColors: EclipseColors = buildEclipseColorsFromSeed(),
    content: @Composable () -> Unit,
) {
    val animSpec = tween<Color>(durationMillis = 650)
    val animatedAmbientPrimary = animateColorAsState(targetColors.ambientPrimary, animSpec, label = "ambientPrimary").value
    val animatedAmbientSecondary = animateColorAsState(targetColors.ambientSecondary, animSpec, label = "ambientSecondary").value
    val animatedAccent = animateColorAsState(targetColors.accent, animSpec, label = "accent").value
    val animatedAccentFill = animateColorAsState(targetColors.accentFill, animSpec, label = "accentFill").value

    val resolvedColors = targetColors.copy(
        ambientPrimary = animatedAmbientPrimary,
        ambientSecondary = animatedAmbientSecondary,
        accent = animatedAccent,
        accentFill = animatedAccentFill,
    )
    val typography = EclipseTypography()

    CompositionLocalProvider(
        LocalEclipseColors provides resolvedColors,
        LocalEclipseTypography provides typography,
        LocalEclipseContentColor provides resolvedColors.textPrimary,
        LocalEclipseTextStyle provides typography.body,
        content = content,
    )
}
