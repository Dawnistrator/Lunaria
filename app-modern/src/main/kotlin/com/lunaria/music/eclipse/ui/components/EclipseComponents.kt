package com.lunaria.music.eclipse.ui.components

import android.os.Build
import androidx.annotation.DrawableRes
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.lunaria.core.model.EqualizerSettings
import com.lunaria.music.eclipse.R
import com.lunaria.music.eclipse.data.EclipseLibraryHelpers
import com.lunaria.music.eclipse.theme.Eclipse
import com.lunaria.music.eclipse.theme.LocalEclipseContentColor
import com.lunaria.music.eclipse.theme.LocalEclipseTextStyle
import kotlin.math.roundToInt

@Composable
fun EclipseText(
    text: String,
    modifier: Modifier = Modifier,
    color: Color = LocalEclipseContentColor.current,
    style: TextStyle = LocalEclipseTextStyle.current,
    maxLines: Int = Int.MAX_VALUE,
    overflow: TextOverflow = TextOverflow.Ellipsis,
    textAlign: TextAlign? = null,
) {
    val merged = if (textAlign != null) style.copy(color = color, textAlign = textAlign) else style.copy(color = color)
    BasicText(
        text = text,
        modifier = modifier,
        style = merged,
        maxLines = maxLines,
        overflow = overflow,
    )
}

@Composable
fun EclipseIcon(
    @DrawableRes resId: Int,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    tint: Color = Eclipse.colors.textPrimary,
) {
    Image(
        painter = painterResource(resId),
        contentDescription = contentDescription,
        modifier = modifier,
        colorFilter = ColorFilter.tint(tint),
    )
}

@Composable
fun EclipseGlassSurface(
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(20.dp),
    elevated: Boolean = false,
    contentPadding: PaddingValues = PaddingValues(0.dp),
    onClick: (() -> Unit)? = null,
    content: @Composable BoxScope.() -> Unit,
) {
    val colors = Eclipse.colors
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    val pressScale by animateFloatAsState(
        targetValue = if (pressed && onClick != null) 0.97f else 1f,
        animationSpec = spring(dampingRatio = 0.7f, stiffness = 500f),
        label = "glassScale",
    )
    val fillColor = if (elevated) colors.glassElevated else colors.glassSurface
    val borderBrush = Brush.verticalGradient(listOf(colors.glassBorderTop, colors.glassBorderBottom))

    val baseModifier = modifier
        .scale(pressScale)
        .clip(shape)
        .background(fillColor, shape)
        .border(BorderStroke(1.dp, borderBrush), shape)

    val interactiveModifier = if (onClick != null) {
        baseModifier.clickable(
            interactionSource = interactionSource,
            indication = null,
            role = Role.Button,
            onClick = onClick,
        )
    } else {
        baseModifier
    }

    Box(
        modifier = interactiveModifier.padding(contentPadding),
        content = content,
    )
}

@Composable
fun EclipsePillTab(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    // Role.Button for pills that run an action; those do not report a selected state.
    role: Role = Role.Tab,
) {
    val colors = Eclipse.colors
    val bg by animateColorAsState(
        targetValue = if (selected) colors.accentFill else colors.glassSurface,
        animationSpec = tween(220),
        label = "pillBg",
    )
    val border by animateColorAsState(
        targetValue = if (selected) colors.accent.copy(alpha = 0.45f) else colors.glassBorderTop,
        animationSpec = tween(220),
        label = "pillBorder",
    )
    val textColor by animateColorAsState(
        targetValue = if (selected) colors.onAccentFill else colors.textSecondary,
        animationSpec = tween(220),
        label = "pillText",
    )

    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) 0.96f else 1f,
        animationSpec = spring(stiffness = 600f),
        label = "pillScale",
    )

    Box(
        modifier = modifier
            .scale(scale)
            .clip(RoundedCornerShape(14.dp))
            .background(bg)
            .border(1.dp, border, RoundedCornerShape(14.dp))
            .clickable(interactionSource = interactionSource, indication = null, role = role, onClick = onClick)
            .then(if (role == Role.Tab) Modifier.semantics { this.selected = selected } else Modifier)
            .padding(horizontal = 14.dp, vertical = 9.dp),
        contentAlignment = Alignment.Center,
    ) {
        EclipseText(
            text = label,
            color = textColor,
            style = Eclipse.type.caption.copy(fontWeight = androidx.compose.ui.text.font.FontWeight.Medium),
            maxLines = 1,
        )
    }
}

@Composable
fun EclipseIconButton(
    @DrawableRes resId: Int,
    contentDescription: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    tint: Color = Eclipse.colors.textPrimary,
    active: Boolean = false,
    size: Dp = 44.dp,
    iconSize: Dp = 20.dp,
) {
    val colors = Eclipse.colors
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) 0.90f else 1f,
        animationSpec = spring(stiffness = 600f),
        label = "iconBtnScale",
    )

    Box(
        modifier = modifier
            .size(size)
            .scale(scale)
            .clip(CircleShape)
            .background(if (active) colors.accentFill.copy(alpha = 0.55f) else Color.Transparent)
            .then(
                if (active) Modifier.border(1.dp, colors.accent.copy(alpha = 0.35f), CircleShape) else Modifier,
            )
            .clickable(
                interactionSource = interactionSource,
                indication = null,
                role = Role.Button,
                onClick = onClick,
            ),
        contentAlignment = Alignment.Center,
    ) {
        EclipseIcon(
            resId = resId,
            contentDescription = contentDescription,
            tint = if (active) colors.accent else tint,
            modifier = Modifier.size(iconSize),
        )
    }
}

@Composable
fun EclipseAmbientBackdrop(
    artworkUri: String?,
    modifier: Modifier = Modifier,
) {
    val colors = Eclipse.colors
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(colors.canvas),
    ) {
        if (artworkUri != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AsyncImage(
                model = artworkUri,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .fillMaxSize()
                    .alpha(0.22f)
                    .blur(72.dp),
            )
        }

        Canvas(modifier = Modifier.fillMaxSize()) {
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(colors.ambientPrimary.copy(alpha = 0.52f), Color.Transparent),
                    center = Offset(size.width * 0.18f, size.height * 0.14f),
                    radius = size.maxDimension * 0.68f,
                ),
                radius = size.maxDimension * 0.68f,
                center = Offset(size.width * 0.18f, size.height * 0.14f),
            )
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(colors.ambientSecondary.copy(alpha = 0.44f), Color.Transparent),
                    center = Offset(size.width * 0.88f, size.height * 0.78f),
                    radius = size.maxDimension * 0.62f,
                ),
                radius = size.maxDimension * 0.62f,
                center = Offset(size.width * 0.88f, size.height * 0.78f),
            )
        }

        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        0f to colors.canvas.copy(alpha = 0.35f),
                        0.45f to Color.Transparent,
                        1f to colors.canvas.copy(alpha = 0.78f),
                    ),
                ),
        )
    }
}

@Composable
fun EclipseArtwork(
    artworkUri: String?,
    size: Dp,
    cornerRadius: Dp,
    contentDescription: String?,
    modifier: Modifier = Modifier,
) {
    val colors = Eclipse.colors
    val shape = RoundedCornerShape(cornerRadius)
    Box(
        modifier = modifier
            .size(size)
            .clip(shape)
            .background(colors.glassElevated)
            .border(1.dp, colors.glassBorderTop, shape),
        contentAlignment = Alignment.Center,
    ) {
        EclipseIcon(
            resId = R.drawable.ic_music_note,
            contentDescription = null,
            tint = colors.textMuted,
            modifier = Modifier.size(size * 0.36f),
        )
        if (!artworkUri.isNullOrBlank()) {
            AsyncImage(
                model = artworkUri,
                contentDescription = contentDescription,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
        }
    }
}

@Composable
fun EclipseScrubber(
    progress: Float,
    onScrubPreview: (Float) -> Unit,
    onScrubFinished: (Float) -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = Eclipse.colors
    var widthPx by remember { mutableFloatStateOf(1f) }
    var isDragging by remember { mutableStateOf(false) }
    var dragFraction by remember { mutableFloatStateOf(progress.coerceIn(0f, 1f)) }
    val displayFraction = if (isDragging) dragFraction else progress.coerceIn(0f, 1f)
    val thumbRadius by animateDpAsState(
        targetValue = if (isDragging) 8.dp else 5.5.dp,
        animationSpec = spring(stiffness = 500f),
        label = "thumbRadius",
    )

    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(32.dp)
            .onSizeChanged { widthPx = it.width.toFloat().coerceAtLeast(1f) }
            .pointerInput(Unit) {
                detectTapGestures { offset ->
                    val frac = (offset.x / widthPx).coerceIn(0f, 1f)
                    onScrubFinished(frac)
                }
            }
            .pointerInput(Unit) {
                detectDragGestures(
                    onDragStart = { start ->
                        isDragging = true
                        dragFraction = (start.x / widthPx).coerceIn(0f, 1f)
                        onScrubPreview(dragFraction)
                    },
                    onDrag = { change, _ ->
                        change.consume()
                        dragFraction = (change.position.x / widthPx).coerceIn(0f, 1f)
                        onScrubPreview(dragFraction)
                    },
                    onDragEnd = {
                        isDragging = false
                        onScrubFinished(dragFraction)
                    },
                    onDragCancel = {
                        isDragging = false
                    },
                )
            }
            .semantics { contentDescription = "Playback progress" },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val trackHeight = 4.dp.toPx()
            val centerY = size.height / 2f
            val corner = CornerRadius(trackHeight / 2f, trackHeight / 2f)

            drawRoundRect(
                color = Color.White.copy(alpha = 0.14f),
                topLeft = Offset(0f, centerY - trackHeight / 2f),
                size = Size(size.width, trackHeight),
                cornerRadius = corner,
            )

            val fillWidth = (size.width * displayFraction).coerceIn(0f, size.width)
            if (fillWidth > 0f) {
                drawRoundRect(
                    brush = Brush.horizontalGradient(listOf(colors.accentFill, colors.accent)),
                    topLeft = Offset(0f, centerY - trackHeight / 2f),
                    size = Size(fillWidth, trackHeight),
                    cornerRadius = corner,
                )
            }

            drawCircle(
                color = colors.accent,
                radius = thumbRadius.toPx(),
                center = Offset(fillWidth, centerY),
            )
        }
    }
}

@Composable
fun EclipseToggle(
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
    contentDescription: String? = null,
) {
    val colors = Eclipse.colors
    val trackColor by animateColorAsState(
        targetValue = if (checked) colors.accentFill else colors.glassElevated,
        animationSpec = tween(200),
        label = "toggleTrack",
    )
    val thumbOffset by animateDpAsState(
        targetValue = if (checked) 22.dp else 3.dp,
        animationSpec = spring(dampingRatio = 0.72f, stiffness = 520f),
        label = "toggleThumb",
    )
    val thumbColor by animateColorAsState(
        targetValue = if (checked) colors.accent else colors.textSecondary,
        animationSpec = tween(200),
        label = "toggleThumbColor",
    )
    val interactionSource = remember { MutableInteractionSource() }

    // The 46 x 26 dp track sits inside a 48 dp touch target that also carries the switch state.
    Box(
        modifier = modifier
            .toggleable(
                value = checked,
                interactionSource = interactionSource,
                indication = null,
                role = Role.Switch,
                onValueChange = onCheckedChange,
            )
            .then(
                if (contentDescription != null) {
                    Modifier.semantics { this.contentDescription = contentDescription }
                } else {
                    Modifier
                },
            )
            .size(48.dp),
        contentAlignment = Alignment.Center,
    ) {
        Box(
            modifier = Modifier
                .size(width = 46.dp, height = 26.dp)
                .clip(CircleShape)
                .background(trackColor)
                .border(1.dp, if (checked) colors.accent.copy(alpha = 0.45f) else colors.glassBorderTop, CircleShape),
            contentAlignment = Alignment.CenterStart,
        ) {
            Box(
                modifier = Modifier
                    .offset { IntOffset(thumbOffset.roundToPx(), 0) }
                    .size(20.dp)
                    .clip(CircleShape)
                    .background(thumbColor),
            )
        }
    }
}

@Composable
fun EclipseBodeCanvas(
    settings: EqualizerSettings,
    modifier: Modifier = Modifier,
) {
    val colors = Eclipse.colors
    val points = remember(settings) { EclipseLibraryHelpers.sampleBodeCurveDb(settings, samplePoints = 56) }

    Canvas(modifier = modifier.fillMaxWidth().height(116.dp)) {
        val padY = 10.dp.toPx()
        val usableH = (size.height - padY * 2f).coerceAtLeast(1f)
        val midY = size.height / 2f

        // -12, 0, +12 dB reference hairlines
        drawLine(Color.White.copy(alpha = 0.08f), Offset(0f, padY), Offset(size.width, padY), strokeWidth = 1f)
        drawLine(Color.White.copy(alpha = 0.18f), Offset(0f, midY), Offset(size.width, midY), strokeWidth = 1.5f)
        drawLine(Color.White.copy(alpha = 0.08f), Offset(0f, size.height - padY), Offset(size.width, size.height - padY), strokeWidth = 1f)

        if (points.size < 2) return@Canvas
        val strokePath = Path()
        val fillPath = Path()

        points.forEachIndexed { idx, (_, db) ->
            val x = (idx.toFloat() / (points.size - 1)) * size.width
            val norm = ((12.0 - db.coerceIn(-12.0, 12.0)) / 24.0).toFloat()
            val y = padY + norm * usableH
            if (idx == 0) {
                strokePath.moveTo(x, y)
                fillPath.moveTo(x, midY)
                fillPath.lineTo(x, y)
            } else {
                strokePath.lineTo(x, y)
                fillPath.lineTo(x, y)
            }
        }
        fillPath.lineTo(size.width, midY)
        fillPath.close()

        val curveColor = if (settings.enabled) colors.accent else colors.textMuted
        drawPath(
            path = fillPath,
            brush = Brush.verticalGradient(
                listOf(curveColor.copy(alpha = 0.28f), curveColor.copy(alpha = 0.03f)),
            ),
        )
        drawPath(
            path = strokePath,
            color = curveColor,
            style = Stroke(width = 2.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
    }
}

@Composable
fun EclipseVerticalBandFader(
    freqLabel: String,
    accessibilityLabel: String,
    gainDb: Float,
    enabled: Boolean,
    onGainPreview: (Float) -> Unit,
    onGainCommit: (Float) -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = Eclipse.colors
    var heightPx by remember { mutableFloatStateOf(1f) }
    // Holds the value under the finger until the persisted setting catches up, so the thumb never
    // jumps back while DataStore writes the committed gain.
    var pendingDb by remember { mutableStateOf<Float?>(null) }
    var dragging by remember { mutableStateOf(false) }
    LaunchedEffect(gainDb) {
        if (!dragging) pendingDb = null
    }
    val clamped = (pendingDb ?: gainDb).coerceIn(EqualizerSettings.MIN_GAIN_DB, EqualizerSettings.MAX_GAIN_DB)
    val trackInset = with(LocalDensity.current) { FADER_TRACK_INSET.toPx() }

    fun previewAt(y: Float) {
        val snapped = EclipseLibraryHelpers.faderGainFromY(y, heightPx, trackInset)
        if (snapped != pendingDb) {
            pendingDb = snapped
            onGainPreview(snapped)
        }
    }

    fun commitPending() {
        dragging = false
        pendingDb?.let(onGainCommit)
    }

    val readout = EclipseLibraryHelpers.formatFaderDb(clamped)
    val spokenValue = EclipseLibraryHelpers.describeFaderDb(clamped)

    Column(
        modifier = modifier.clearAndSetSemantics {
            contentDescription = "$accessibilityLabel band"
            stateDescription = spokenValue
            progressBarRangeInfo = ProgressBarRangeInfo(
                current = clamped,
                range = EqualizerSettings.MIN_GAIN_DB..EqualizerSettings.MAX_GAIN_DB,
                steps = FADER_STEPS,
            )
            if (enabled) {
                setProgress { target ->
                    val snapped = EclipseLibraryHelpers.snapHalfDb(target)
                        .coerceIn(EqualizerSettings.MIN_GAIN_DB, EqualizerSettings.MAX_GAIN_DB)
                    pendingDb = snapped
                    onGainCommit(snapped)
                    true
                }
            } else {
                disabled()
            }
        },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        // Five-character readouts such as "-11.5" drop one point so they fit a 30 dp column.
        val readoutStyle = if (readout.length >= 5) {
            Eclipse.type.monoBadge.copy(fontSize = 10.sp)
        } else {
            Eclipse.type.monoBadge
        }
        EclipseText(
            text = readout,
            color = if (enabled && kotlin.math.abs(clamped) >= 0.4f) colors.accent else colors.textMuted,
            style = readoutStyle,
            maxLines = 1,
            overflow = TextOverflow.Visible,
            modifier = Modifier.wrapContentWidth(unbounded = true),
        )

        Box(
            modifier = Modifier
                .width(28.dp)
                .height(144.dp)
                .onSizeChanged { heightPx = it.height.toFloat().coerceAtLeast(1f) }
                .pointerInput(enabled) {
                    if (!enabled) return@pointerInput
                    detectTapGestures { offset ->
                        previewAt(offset.y)
                        commitPending()
                    }
                }
                .pointerInput(enabled) {
                    if (!enabled) return@pointerInput
                    detectDragGestures(
                        onDragStart = { offset ->
                            dragging = true
                            previewAt(offset.y)
                        },
                        onDragEnd = { commitPending() },
                        onDragCancel = { commitPending() },
                    ) { change, _ ->
                        change.consume()
                        previewAt(change.position.y)
                    }
                },
            contentAlignment = Alignment.Center,
        ) {
            Canvas(modifier = Modifier.fillMaxHeight().width(24.dp)) {
                val trackW = 4.dp.toPx()
                val centerX = size.width / 2f
                val topPad = FADER_TRACK_INSET.toPx()
                val usableH = (size.height - topPad * 2f).coerceAtLeast(1f)
                val midY = topPad + usableH / 2f

                drawRoundRect(
                    color = Color.White.copy(alpha = 0.10f),
                    topLeft = Offset(centerX - trackW / 2f, topPad),
                    size = Size(trackW, usableH),
                    cornerRadius = CornerRadius(trackW / 2f, trackW / 2f),
                )

                val norm = (EqualizerSettings.MAX_GAIN_DB - clamped) /
                    (EqualizerSettings.MAX_GAIN_DB - EqualizerSettings.MIN_GAIN_DB)
                val thumbY = topPad + norm * usableH
                val activeColor = if (enabled) colors.accent else colors.textMuted

                val barTop = minOf(midY, thumbY)
                val barBottom = maxOf(midY, thumbY)
                if (barBottom - barTop > 1f) {
                    drawRoundRect(
                        color = activeColor.copy(alpha = 0.65f),
                        topLeft = Offset(centerX - trackW / 2f, barTop),
                        size = Size(trackW, barBottom - barTop),
                        cornerRadius = CornerRadius(trackW / 2f, trackW / 2f),
                    )
                }

                drawCircle(
                    color = activeColor,
                    radius = 6.dp.toPx(),
                    center = Offset(centerX, thumbY),
                )
            }
        }

        EclipseText(
            text = freqLabel,
            color = colors.textSecondary,
            style = Eclipse.type.monoBadge,
        )
    }
}

private val FADER_TRACK_INSET = 8.dp

// 24 dB in 0.5 dB increments: 49 positions, 47 between the end points.
private const val FADER_STEPS = 47
