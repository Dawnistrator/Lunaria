package com.lunaria.music.eclipse.ui.screens

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import com.lunaria.core.model.AudioCapabilitiesSnapshot
import com.lunaria.core.model.LrcParser
import com.lunaria.core.model.PlaybackState
import com.lunaria.core.model.RepeatMode
import com.lunaria.core.model.Track
import com.lunaria.music.eclipse.R
import com.lunaria.music.eclipse.data.EclipseLibraryHelpers
import com.lunaria.music.eclipse.data.EclipseLyricsUiState
import com.lunaria.music.eclipse.theme.Eclipse
import com.lunaria.music.eclipse.ui.components.EclipseAmbientBackdrop
import com.lunaria.music.eclipse.ui.components.EclipseArtwork
import com.lunaria.music.eclipse.ui.components.EclipseGlassSurface
import com.lunaria.music.eclipse.ui.components.EclipseIcon
import com.lunaria.music.eclipse.ui.components.EclipseIconButton
import com.lunaria.music.eclipse.ui.components.EclipsePillTab
import com.lunaria.music.eclipse.ui.components.EclipseScrubber
import com.lunaria.music.eclipse.ui.components.EclipseText
import kotlin.math.roundToInt

private enum class NowPlayingPane {
    ARTWORK,
    LYRICS,
    QUEUE,
}

@Composable
fun EclipseNowPlayingOverlay(
    playbackState: PlaybackState,
    capabilities: AudioCapabilitiesSnapshot,
    lyricsState: EclipseLyricsUiState,
    onCollapse: () -> Unit,
    onTogglePlayPause: () -> Unit,
    onNext: () -> Unit,
    onPrevious: () -> Unit,
    onSeek: (Long) -> Unit,
    onToggleShuffle: () -> Unit,
    onCycleRepeat: () -> Unit,
    onToggleFavorite: (Track) -> Unit,
    onSkipToQueueIndex: (Int) -> Unit,
    onRemoveQueueItem: (Int) -> Unit,
    onOpenEqualizer: () -> Unit,
    onDismissError: () -> Unit,
) {
    val track = playbackState.currentTrack ?: return
    val colors = Eclipse.colors
    var activePane by remember { mutableStateOf(NowPlayingPane.ARTWORK) }
    var dismissOffsetY by remember { mutableFloatStateOf(0f) }
    var scrubPreviewFraction by remember { mutableStateOf<Float?>(null) }

    val artworkScale by animateFloatAsState(
        targetValue = if (playbackState.isPlaying) 1f else 0.93f,
        animationSpec = spring(dampingRatio = 0.72f, stiffness = 280f),
        label = "npArtScale",
    )

    Box(
        modifier = Modifier
            .fillMaxSize()
            .offset { IntOffset(0, dismissOffsetY.roundToInt().coerceAtLeast(0)) },
    ) {
        EclipseAmbientBackdrop(artworkUri = track.artworkUri)

        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 20.dp, vertical = 10.dp),
        ) {
            // Drag-down header
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .pointerInput(Unit) {
                        detectVerticalDragGestures(
                            onVerticalDrag = { _, dragAmount ->
                                dismissOffsetY = (dismissOffsetY + dragAmount).coerceAtLeast(0f)
                            },
                            onDragEnd = {
                                if (dismissOffsetY > 240f) {
                                    dismissOffsetY = 0f
                                    onCollapse()
                                } else {
                                    dismissOffsetY = 0f
                                }
                            },
                            onDragCancel = { dismissOffsetY = 0f },
                        )
                    },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                EclipseIconButton(
                    resId = R.drawable.ic_keyboard_arrow_down,
                    contentDescription = "Collapse",
                    onClick = onCollapse,
                )
                Column(
                    modifier = Modifier.weight(1f),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Box(
                        modifier = Modifier
                            .width(36.dp)
                            .height(4.dp)
                            .clip(CircleShape)
                            .background(colors.textMuted.copy(alpha = 0.45f)),
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    val queuePos = if (playbackState.queue.isNotEmpty() && playbackState.currentIndex >= 0) {
                        "${playbackState.currentIndex + 1} / ${playbackState.queue.size}"
                    } else {
                        "NOW PLAYING"
                    }
                    EclipseText(
                        text = queuePos,
                        style = Eclipse.type.monoBadge,
                        color = colors.textMuted,
                    )
                }
                EclipseIconButton(
                    resId = R.drawable.ic_tune,
                    contentDescription = "Open equalizer",
                    onClick = onOpenEqualizer,
                )
            }

            // Mode selector pills
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
            ) {
                EclipsePillTab(
                    label = "Artwork",
                    selected = activePane == NowPlayingPane.ARTWORK,
                    onClick = { activePane = NowPlayingPane.ARTWORK },
                )
                EclipsePillTab(
                    label = "Lyrics",
                    selected = activePane == NowPlayingPane.LYRICS,
                    onClick = { activePane = NowPlayingPane.LYRICS },
                )
                EclipsePillTab(
                    label = "Queue",
                    selected = activePane == NowPlayingPane.QUEUE,
                    onClick = { activePane = NowPlayingPane.QUEUE },
                )
            }

            playbackState.errorMessage?.let { error ->
                Spacer(modifier = Modifier.height(10.dp))
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(colors.errorSurface)
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        EclipseText(
                            text = error,
                            style = Eclipse.type.caption,
                            color = colors.errorText,
                            modifier = Modifier.weight(1f),
                        )
                        EclipseIconButton(
                            resId = R.drawable.ic_close,
                            contentDescription = "Dismiss error",
                            tint = colors.errorText,
                            onClick = onDismissError,
                            size = 28.dp,
                            iconSize = 14.dp,
                        )
                    }
                }
            }

            // Center stage
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .padding(vertical = 14.dp),
                contentAlignment = Alignment.Center,
            ) {
                when (activePane) {
                    NowPlayingPane.ARTWORK -> {
                        var swipeAccumX by remember { mutableFloatStateOf(0f) }
                        Box(
                            modifier = Modifier
                                .scale(artworkScale)
                                .pointerInput(track.id) {
                                    detectHorizontalDragGestures(
                                        onDragStart = { swipeAccumX = 0f },
                                        onHorizontalDrag = { _, dragAmount -> swipeAccumX += dragAmount },
                                        onDragEnd = {
                                            when {
                                                swipeAccumX < -120f -> onNext()
                                                swipeAccumX > 120f -> onPrevious()
                                            }
                                            swipeAccumX = 0f
                                        },
                                    )
                                },
                        ) {
                            EclipseArtwork(
                                artworkUri = track.artworkUri,
                                size = 280.dp,
                                cornerRadius = 26.dp,
                                contentDescription = track.title,
                            )
                        }
                    }

                    NowPlayingPane.LYRICS -> {
                        EclipseLyricsPane(
                            lyricsState = lyricsState,
                            positionMs = playbackState.positionMs,
                            onSeek = onSeek,
                        )
                    }

                    NowPlayingPane.QUEUE -> {
                        EclipseQueuePane(
                            queue = playbackState.queue,
                            currentIndex = playbackState.currentIndex,
                            onSkipTo = onSkipToQueueIndex,
                            onRemoveAt = onRemoveQueueItem,
                        )
                    }
                }
            }

            // Track Info & Audio Spec Badge
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    EclipseText(
                        text = track.title,
                        style = Eclipse.type.screenTitle,
                        color = colors.textPrimary,
                        maxLines = 2,
                    )
                    EclipseText(
                        text = "${track.artist} • ${track.album}",
                        style = Eclipse.type.body,
                        color = colors.textSecondary,
                        maxLines = 1,
                        modifier = Modifier.padding(top = 3.dp),
                    )
                }
                EclipseIconButton(
                    resId = if (track.isFavorite) R.drawable.ic_favorite_filled else R.drawable.ic_favorite_outlined,
                    contentDescription = "Favorite",
                    tint = if (track.isFavorite) colors.accent else colors.textSecondary,
                    onClick = { onToggleFavorite(track) },
                )
            }

            Spacer(modifier = Modifier.height(10.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(colors.glassElevated)
                        .border(1.dp, colors.glassBorderTop, RoundedCornerShape(8.dp))
                        .padding(horizontal = 10.dp, vertical = 4.dp),
                ) {
                    EclipseText(
                        text = EclipseLibraryHelpers.formatAudioSpec(track.audioSpec),
                        style = Eclipse.type.monoBadge,
                        color = colors.accent,
                    )
                }

                Box(
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .clip(RoundedCornerShape(8.dp))
                        .background(colors.glassSurface)
                        .border(1.dp, colors.glassBorderTop, RoundedCornerShape(8.dp))
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                            onClick = onOpenEqualizer,
                        )
                        .padding(horizontal = 10.dp, vertical = 4.dp),
                ) {
                    EclipseText(
                        text = capabilities.activeOutputSummary,
                        style = Eclipse.type.monoBadge,
                        color = colors.textSecondary,
                        maxLines = 1,
                    )
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            // Scrubber + Timecodes
            EclipseScrubber(
                progress = playbackState.progress,
                onScrubPreview = { frac -> scrubPreviewFraction = frac },
                onScrubFinished = { frac ->
                    scrubPreviewFraction = null
                    val targetMs = (playbackState.durationMs * frac).toLong().coerceAtLeast(0L)
                    onSeek(targetMs)
                },
            )
            val displayElapsedMs = scrubPreviewFraction?.let { (playbackState.durationMs * it).toLong() }
                ?: playbackState.positionMs
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                EclipseText(
                    text = EclipseLibraryHelpers.formatDurationMs(displayElapsedMs),
                    style = Eclipse.type.monoReadout,
                    color = colors.textMuted,
                )
                EclipseText(
                    text = EclipseLibraryHelpers.formatDurationMs(playbackState.durationMs),
                    style = Eclipse.type.monoReadout,
                    color = colors.textMuted,
                )
            }

            Spacer(modifier = Modifier.height(14.dp))

            // Transport Controls
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 10.dp),
                horizontalArrangement = Arrangement.SpaceEvenly,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                EclipseIconButton(
                    resId = R.drawable.ic_shuffle,
                    contentDescription = "Shuffle",
                    onClick = onToggleShuffle,
                    active = playbackState.shuffleEnabled,
                    tint = colors.textMuted,
                )
                EclipseIconButton(
                    resId = R.drawable.ic_skip_previous,
                    contentDescription = "Previous",
                    onClick = onPrevious,
                    size = 52.dp,
                    iconSize = 28.dp,
                )

                val playInteraction = remember { MutableInteractionSource() }
                Box(
                    modifier = Modifier
                        .size(68.dp)
                        .clip(CircleShape)
                        .background(colors.accentFill)
                        .border(1.dp, colors.accent.copy(alpha = 0.5f), CircleShape)
                        .clickable(
                            interactionSource = playInteraction,
                            indication = null,
                            onClick = onTogglePlayPause,
                        ),
                    contentAlignment = Alignment.Center,
                ) {
                    EclipseIcon(
                        resId = if (playbackState.isPlaying) R.drawable.ic_pause else R.drawable.ic_play_arrow,
                        contentDescription = if (playbackState.isPlaying) "Pause" else "Play",
                        tint = colors.onAccentFill,
                        modifier = Modifier.size(30.dp),
                    )
                }

                EclipseIconButton(
                    resId = R.drawable.ic_skip_next,
                    contentDescription = "Next",
                    onClick = onNext,
                    size = 52.dp,
                    iconSize = 28.dp,
                )
                EclipseIconButton(
                    resId = if (playbackState.repeatMode == RepeatMode.ONE) R.drawable.ic_repeat_one else R.drawable.ic_repeat,
                    contentDescription = "Repeat mode",
                    onClick = onCycleRepeat,
                    active = playbackState.repeatMode != RepeatMode.OFF,
                    tint = colors.textMuted,
                )
            }
        }
    }
}

@Composable
private fun EclipseLyricsPane(
    lyricsState: EclipseLyricsUiState,
    positionMs: Long,
    onSeek: (Long) -> Unit,
) {
    val colors = Eclipse.colors
    val parsed = lyricsState.lyrics
    if (lyricsState.isLoading) {
        EclipseText("Loading lyrics...", style = Eclipse.type.body, color = colors.textMuted)
        return
    }
    if (parsed == null || parsed.lines.isEmpty()) {
        EclipseGlassSurface(
            contentPadding = PaddingValues(20.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            EclipseText(
                text = "No local .lrc or embedded lyrics found for this track.",
                style = Eclipse.type.body,
                color = colors.textSecondary,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth(),
            )
        }
        return
    }

    val listState = rememberLazyListState()
    val activeIdx = remember(parsed.lines, positionMs) {
        if (parsed.isSynced) LrcParser.activeLineIndexAt(parsed.lines, positionMs) else -1
    }

    LaunchedEffect(activeIdx) {
        if (parsed.isSynced && activeIdx >= 0) {
            listState.animateScrollToItem((activeIdx - 2).coerceAtLeast(0))
        }
    }

    LazyColumn(
        state = listState,
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        itemsIndexed(parsed.lines) { idx, line ->
            val isActive = parsed.isSynced && idx == activeIdx
            EclipseText(
                text = line.text,
                style = if (isActive) Eclipse.type.lyricActive else Eclipse.type.lyricIdle,
                color = if (isActive) colors.accent else colors.textSecondary.copy(alpha = 0.72f),
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable(
                        enabled = parsed.isSynced,
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                        onClick = { onSeek(line.timestampMs) },
                    )
                    .padding(vertical = 2.dp),
            )
        }
    }
}

@Composable
private fun EclipseQueuePane(
    queue: List<Track>,
    currentIndex: Int,
    onSkipTo: (Int) -> Unit,
    onRemoveAt: (Int) -> Unit,
) {
    val colors = Eclipse.colors
    if (queue.isEmpty()) {
        EclipseText("Queue is empty", style = Eclipse.type.body, color = colors.textMuted)
        return
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        itemsIndexed(queue) { idx, item ->
            val isCurrent = idx == currentIndex
            EclipseGlassSurface(
                shape = RoundedCornerShape(14.dp),
                elevated = isCurrent,
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                onClick = { onSkipTo(idx) },
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    EclipseText(
                        text = "${idx + 1}",
                        style = Eclipse.type.monoBadge,
                        color = if (isCurrent) colors.accent else colors.textMuted,
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        EclipseText(
                            text = item.title,
                            style = Eclipse.type.cardTitle,
                            color = if (isCurrent) colors.accent else colors.textPrimary,
                            maxLines = 1,
                        )
                        EclipseText(
                            text = item.artist,
                            style = Eclipse.type.caption,
                            color = colors.textSecondary,
                            maxLines = 1,
                        )
                    }
                    if (!isCurrent && queue.size > 1) {
                        EclipseIconButton(
                            resId = R.drawable.ic_close,
                            contentDescription = "Remove from queue",
                            tint = colors.textMuted,
                            onClick = { onRemoveAt(idx) },
                            size = 32.dp,
                            iconSize = 16.dp,
                        )
                    }
                }
            }
        }
    }
}
