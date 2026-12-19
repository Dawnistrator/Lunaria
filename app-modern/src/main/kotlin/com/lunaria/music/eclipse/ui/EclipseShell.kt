package com.lunaria.music.eclipse.ui

import androidx.activity.compose.BackHandler
import androidx.annotation.DrawableRes
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.lunaria.core.mediascanner.scanner.ScanStatus
import com.lunaria.core.model.AlbumSummary
import com.lunaria.core.model.ArtistSummary
import com.lunaria.core.model.AudioCapabilitiesSnapshot
import com.lunaria.core.model.AudioPermissionStatus
import com.lunaria.core.model.DeviceEqProfile
import com.lunaria.core.model.EqualizerPreset
import com.lunaria.core.model.EqualizerSettings
import com.lunaria.core.model.FolderSummary
import com.lunaria.core.model.PlaybackState
import com.lunaria.core.model.ReplayGainMode
import com.lunaria.core.model.Track
import com.lunaria.music.eclipse.R
import com.lunaria.music.eclipse.data.EclipseDetailTarget
import com.lunaria.music.eclipse.data.EclipseDockTab
import com.lunaria.music.eclipse.data.EclipseLibrarySubTab
import com.lunaria.music.eclipse.data.EclipseLyricsUiState
import com.lunaria.music.eclipse.theme.Eclipse
import com.lunaria.music.eclipse.ui.components.EclipseAmbientBackdrop
import com.lunaria.music.eclipse.ui.components.EclipseArtwork
import com.lunaria.music.eclipse.ui.components.EclipseGlassSurface
import com.lunaria.music.eclipse.ui.components.EclipseIcon
import com.lunaria.music.eclipse.ui.components.EclipseIconButton
import com.lunaria.music.eclipse.ui.components.EclipseText
import com.lunaria.music.eclipse.ui.screens.EclipseDetailScreen
import com.lunaria.music.eclipse.ui.screens.EclipseEqualizerScreen
import com.lunaria.music.eclipse.ui.screens.EclipseFoldersScreen
import com.lunaria.music.eclipse.ui.screens.EclipseLibraryScreen
import com.lunaria.music.eclipse.ui.screens.EclipseNowPlayingOverlay
import com.lunaria.music.eclipse.ui.screens.EclipseSearchScreen

@Composable
fun EclipseShell(
    audioPermission: AudioPermissionStatus,
    onPermissionAction: () -> Unit,
    tracks: List<Track>,
    albums: List<AlbumSummary>,
    artists: List<ArtistSummary>,
    folders: List<FolderSummary>,
    scanState: ScanStatus,
    playbackState: PlaybackState,
    equalizerSettings: EqualizerSettings,
    audioCapabilities: AudioCapabilitiesSnapshot,
    deviceEqProfiles: Map<String, DeviceEqProfile>,
    lyricsState: EclipseLyricsUiState,
    onRescan: () -> Unit,
    onPlayTracks: (List<Track>, Int) -> Unit,
    onTogglePlayPause: () -> Unit,
    onNext: () -> Unit,
    onPrevious: () -> Unit,
    onSeek: (Long) -> Unit,
    onToggleShuffle: () -> Unit,
    onCycleRepeat: () -> Unit,
    onToggleFavorite: (Track) -> Unit,
    onSkipToQueueIndex: (Int) -> Unit,
    onRemoveQueueItem: (Int) -> Unit,
    onDismissError: () -> Unit,
    onSetEqEnabled: (Boolean) -> Unit,
    onApplyEqPreset: (EqualizerPreset) -> Unit,
    onPreviewBandGain: (Int, Float) -> Unit,
    onSetBandGain: (Int, Float) -> Unit,
    onSetPreamp: (Float) -> Unit,
    onSetReplayGainMode: (ReplayGainMode) -> Unit,
    onResetEq: () -> Unit,
    onSaveProfileForActiveDevice: () -> Unit,
    onApplyDeviceProfile: (DeviceEqProfile) -> Unit,
    onRemoveDeviceProfile: (String) -> Unit,
    onOpenBluetoothSettings: () -> Unit,
    onOpenDeveloperOptions: () -> Unit,
) {
    var activeTab by remember { mutableStateOf(EclipseDockTab.LIBRARY) }
    var librarySubTab by remember { mutableStateOf(EclipseLibrarySubTab.SONGS) }
    var detailTarget by remember { mutableStateOf<EclipseDetailTarget?>(null) }
    var searchQuery by remember { mutableStateOf("") }
    var isNowPlayingOpen by remember { mutableStateOf(false) }

    BackHandler(enabled = isNowPlayingOpen || detailTarget != null || activeTab != EclipseDockTab.LIBRARY) {
        when {
            isNowPlayingOpen -> isNowPlayingOpen = false
            detailTarget != null -> detailTarget = null
            activeTab != EclipseDockTab.LIBRARY -> activeTab = EclipseDockTab.LIBRARY
        }
    }

    val hasMiniPlayer = playbackState.currentTrack != null
    val contentBottomPadding = if (hasMiniPlayer) 174.dp else 104.dp

    Box(modifier = Modifier.fillMaxSize()) {
        EclipseAmbientBackdrop(artworkUri = playbackState.currentTrack?.artworkUri)

        if (audioPermission != AudioPermissionStatus.Granted) {
            EclipsePermissionState(
                status = audioPermission,
                onAction = onPermissionAction,
            )
        } else {
            val detail = detailTarget
            if (detail != null) {
                EclipseDetailScreen(
                    detail = detail,
                    allTracks = tracks,
                    activeTrackId = playbackState.currentTrack?.id,
                    bottomPadding = contentBottomPadding,
                    onBack = { detailTarget = null },
                    onPlayTracks = onPlayTracks,
                    onToggleFavorite = onToggleFavorite,
                )
            } else if (tracks.isEmpty() && activeTab == EclipseDockTab.LIBRARY && scanState !is ScanStatus.Scanning) {
                EclipseEmptyLibraryState(onRescan = onRescan)
            } else {
                when (activeTab) {
                    EclipseDockTab.LIBRARY -> EclipseLibraryScreen(
                        tracks = tracks,
                        albums = albums,
                        artists = artists,
                        activeSubTab = librarySubTab,
                        activeTrackId = playbackState.currentTrack?.id,
                        scanState = scanState,
                        bottomPadding = contentBottomPadding,
                        onSelectSubTab = { librarySubTab = it },
                        onRescan = onRescan,
                        onPlayTracks = onPlayTracks,
                        onOpenAlbum = { detailTarget = EclipseDetailTarget.Album(it) },
                        onOpenArtist = { detailTarget = EclipseDetailTarget.Artist(it) },
                        onToggleFavorite = onToggleFavorite,
                    )

                    EclipseDockTab.FOLDERS -> EclipseFoldersScreen(
                        folders = folders,
                        bottomPadding = contentBottomPadding,
                        onOpenFolder = { detailTarget = EclipseDetailTarget.Folder(it) },
                    )

                    EclipseDockTab.EQUALIZER -> EclipseEqualizerScreen(
                        settings = equalizerSettings,
                        capabilities = audioCapabilities,
                        deviceProfiles = deviceEqProfiles,
                        bottomPadding = contentBottomPadding,
                        onSetEnabled = onSetEqEnabled,
                        onApplyPreset = onApplyEqPreset,
                        onPreviewBandGain = onPreviewBandGain,
                        onSetBandGain = onSetBandGain,
                        onSetPreamp = onSetPreamp,
                        onSetReplayGainMode = onSetReplayGainMode,
                        onResetEq = onResetEq,
                        onSaveProfileForActiveDevice = onSaveProfileForActiveDevice,
                        onApplyDeviceProfile = onApplyDeviceProfile,
                        onRemoveDeviceProfile = onRemoveDeviceProfile,
                        onOpenBluetoothSettings = onOpenBluetoothSettings,
                        onOpenDeveloperOptions = onOpenDeveloperOptions,
                    )

                    EclipseDockTab.SEARCH -> EclipseSearchScreen(
                        query = searchQuery,
                        tracks = tracks,
                        albums = albums,
                        artists = artists,
                        folders = folders,
                        activeTrackId = playbackState.currentTrack?.id,
                        bottomPadding = contentBottomPadding,
                        onQueryChange = { searchQuery = it },
                        onPlayTracks = onPlayTracks,
                        onOpenAlbum = { detailTarget = EclipseDetailTarget.Album(it) },
                        onOpenArtist = { detailTarget = EclipseDetailTarget.Artist(it) },
                        onOpenFolder = { detailTarget = EclipseDetailTarget.Folder(it) },
                        onToggleFavorite = onToggleFavorite,
                    )
                }
            }

            // Floating Mini-Player + Glass Bottom Dock over soft fade scrim
            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .background(
                        Brush.verticalGradient(
                            0f to Color.Transparent,
                            0.38f to Eclipse.colors.canvas.copy(alpha = 0.84f),
                            1f to Eclipse.colors.canvas.copy(alpha = 0.96f),
                        ),
                    ),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .navigationBarsPadding()
                        .padding(start = 16.dp, end = 16.dp, top = 20.dp, bottom = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    playbackState.currentTrack?.let { current ->
                        EclipseMiniPlayer(
                            track = current,
                            isPlaying = playbackState.isPlaying,
                            progress = playbackState.progress,
                            onOpenNowPlaying = { isNowPlayingOpen = true },
                            onTogglePlayPause = onTogglePlayPause,
                            onNext = onNext,
                            onPrevious = onPrevious,
                        )
                    }

                    EclipseBottomDock(
                        activeTab = activeTab,
                        onSelectTab = { next ->
                            detailTarget = null
                            activeTab = next
                        },
                    )
                }
            }
        }

        AnimatedVisibility(
            visible = isNowPlayingOpen && playbackState.currentTrack != null,
            enter = slideInVertically(initialOffsetY = { it }) + fadeIn(),
            exit = slideOutVertically(targetOffsetY = { it }) + fadeOut(),
        ) {
            EclipseNowPlayingOverlay(
                playbackState = playbackState,
                capabilities = audioCapabilities,
                lyricsState = lyricsState,
                onCollapse = { isNowPlayingOpen = false },
                onTogglePlayPause = onTogglePlayPause,
                onNext = onNext,
                onPrevious = onPrevious,
                onSeek = onSeek,
                onToggleShuffle = onToggleShuffle,
                onCycleRepeat = onCycleRepeat,
                onToggleFavorite = onToggleFavorite,
                onSkipToQueueIndex = onSkipToQueueIndex,
                onRemoveQueueItem = onRemoveQueueItem,
                onOpenEqualizer = {
                    isNowPlayingOpen = false
                    detailTarget = null
                    activeTab = EclipseDockTab.EQUALIZER
                },
                onDismissError = onDismissError,
            )
        }
    }
}

@Composable
private fun EclipseMiniPlayer(
    track: Track,
    isPlaying: Boolean,
    progress: Float,
    onOpenNowPlaying: () -> Unit,
    onTogglePlayPause: () -> Unit,
    onNext: () -> Unit,
    onPrevious: () -> Unit,
) {
    val colors = Eclipse.colors
    var swipeX by remember { mutableFloatStateOf(0f) }
    var swipeY by remember { mutableFloatStateOf(0f) }

    EclipseGlassSurface(
        shape = RoundedCornerShape(18.dp),
        elevated = true,
        onClick = onOpenNowPlaying,
        modifier = Modifier
            .fillMaxWidth()
            .pointerInput(track.id) {
                detectHorizontalDragGestures(
                    onDragStart = { swipeX = 0f },
                    onHorizontalDrag = { _, dragAmount -> swipeX += dragAmount },
                    onDragEnd = {
                        when {
                            swipeX < -90f -> onNext()
                            swipeX > 90f -> onPrevious()
                        }
                        swipeX = 0f
                    },
                )
            }
            .pointerInput(Unit) {
                detectVerticalDragGestures(
                    onDragStart = { swipeY = 0f },
                    onVerticalDrag = { _, dragAmount -> swipeY += dragAmount },
                    onDragEnd = {
                        if (swipeY < -72f) onOpenNowPlaying()
                        swipeY = 0f
                    },
                )
            },
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                EclipseArtwork(
                    artworkUri = track.artworkUri,
                    size = 42.dp,
                    cornerRadius = 10.dp,
                    contentDescription = track.title,
                )
                Column(modifier = Modifier.weight(1f)) {
                    EclipseText(
                        text = track.title,
                        style = Eclipse.type.cardTitle,
                        color = colors.textPrimary,
                        maxLines = 1,
                    )
                    EclipseText(
                        text = track.artist,
                        style = Eclipse.type.caption,
                        color = colors.textSecondary,
                        maxLines = 1,
                    )
                }
                EclipseIconButton(
                    resId = if (isPlaying) R.drawable.ic_pause else R.drawable.ic_play_arrow,
                    contentDescription = if (isPlaying) "Pause" else "Play",
                    onClick = onTogglePlayPause,
                    active = true,
                    size = 40.dp,
                    iconSize = 20.dp,
                )
                EclipseIconButton(
                    resId = R.drawable.ic_skip_next,
                    contentDescription = "Next",
                    onClick = onNext,
                    tint = colors.textSecondary,
                    size = 36.dp,
                    iconSize = 20.dp,
                )
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(2.dp)
                    .background(colors.canvas.copy(alpha = 0.45f)),
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(progress.coerceIn(0f, 1f))
                        .height(2.dp)
                        .background(colors.accent),
                )
            }
        }
    }
}

@Composable
private fun EclipseBottomDock(
    activeTab: EclipseDockTab,
    onSelectTab: (EclipseDockTab) -> Unit,
) {
    EclipseGlassSurface(
        shape = RoundedCornerShape(24.dp),
        elevated = true,
        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            DockItem(
                label = "Library",
                iconRes = if (activeTab == EclipseDockTab.LIBRARY) R.drawable.ic_library_music_filled else R.drawable.ic_library_music_outlined,
                selected = activeTab == EclipseDockTab.LIBRARY,
                onClick = { onSelectTab(EclipseDockTab.LIBRARY) },
                modifier = Modifier.weight(1f),
            )
            DockItem(
                label = "Folders",
                iconRes = R.drawable.ic_folder,
                selected = activeTab == EclipseDockTab.FOLDERS,
                onClick = { onSelectTab(EclipseDockTab.FOLDERS) },
                modifier = Modifier.weight(1f),
            )
            DockItem(
                label = "DSP",
                iconRes = R.drawable.ic_graphic_eq,
                selected = activeTab == EclipseDockTab.EQUALIZER,
                onClick = { onSelectTab(EclipseDockTab.EQUALIZER) },
                modifier = Modifier.weight(1f),
            )
            DockItem(
                label = "Search",
                iconRes = R.drawable.ic_search,
                selected = activeTab == EclipseDockTab.SEARCH,
                onClick = { onSelectTab(EclipseDockTab.SEARCH) },
                modifier = Modifier.weight(1f),
            )
        }
    }
}

@Composable
private fun DockItem(
    label: String,
    @DrawableRes iconRes: Int,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = Eclipse.colors
    val tint = if (selected) colors.accent else colors.textMuted
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(16.dp))
            .background(if (selected) colors.accentFill.copy(alpha = 0.42f) else colors.canvas.copy(alpha = 0f))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick,
            )
            .padding(vertical = 8.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            EclipseIcon(
                resId = iconRes,
                contentDescription = label,
                tint = tint,
                modifier = Modifier.size(20.dp),
            )
            Spacer(modifier = Modifier.height(3.dp))
            EclipseText(
                text = label,
                style = Eclipse.type.monoBadge,
                color = tint,
            )
        }
    }
}

@Composable
private fun EclipsePermissionState(
    status: AudioPermissionStatus,
    onAction: () -> Unit,
) {
    val colors = Eclipse.colors
    val isPermanent = status == AudioPermissionStatus.PermanentlyDenied

    Box(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(24.dp),
        contentAlignment = Alignment.Center,
    ) {
        EclipseGlassSurface(
            elevated = true,
            shape = RoundedCornerShape(24.dp),
            contentPadding = PaddingValues(24.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Box(
                    modifier = Modifier
                        .size(56.dp)
                        .clip(CircleShape)
                        .background(colors.accentFill.copy(alpha = 0.5f))
                        .border(1.dp, colors.accent.copy(alpha = 0.45f), CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    EclipseIcon(
                        resId = R.drawable.ic_music_note,
                        contentDescription = null,
                        tint = colors.accent,
                        modifier = Modifier.size(26.dp),
                    )
                }
                Spacer(modifier = Modifier.height(16.dp))
                EclipseText(
                    text = if (isPermanent) "Permission blocked" else "Access local audio",
                    style = Eclipse.type.screenTitle,
                    color = colors.textPrimary,
                    textAlign = TextAlign.Center,
                )
                Spacer(modifier = Modifier.height(8.dp))
                EclipseText(
                    text = if (isPermanent) {
                        "Enable audio storage access in Android App Settings so Lunaria Eclipse can index your local files."
                    } else {
                        "Lunaria Eclipse reads local FLAC, WAV, ALAC, and MP3 tracks directly on your device. Zero network permissions."
                    },
                    style = Eclipse.type.body,
                    color = colors.textSecondary,
                    textAlign = TextAlign.Center,
                )
                Spacer(modifier = Modifier.height(20.dp))
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(14.dp))
                        .background(colors.accentFill)
                        .border(1.dp, colors.accent.copy(alpha = 0.45f), RoundedCornerShape(14.dp))
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                            onClick = onAction,
                        )
                        .padding(horizontal = 22.dp, vertical = 12.dp),
                ) {
                    EclipseText(
                        text = if (isPermanent) "Open App Settings" else "Grant Storage Access",
                        style = Eclipse.type.cardTitle.copy(fontWeight = FontWeight.Medium),
                        color = colors.onAccentFill,
                    )
                }
            }
        }
    }
}

@Composable
private fun EclipseEmptyLibraryState(onRescan: () -> Unit) {
    val colors = Eclipse.colors
    Box(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 24.dp),
        contentAlignment = Alignment.Center,
    ) {
        EclipseGlassSurface(
            elevated = true,
            shape = RoundedCornerShape(24.dp),
            contentPadding = PaddingValues(24.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.fillMaxWidth(),
            ) {
                EclipseText(
                    text = "No local tracks found",
                    style = Eclipse.type.screenTitle,
                    color = colors.textPrimary,
                )
                Spacer(modifier = Modifier.height(8.dp))
                EclipseText(
                    text = "Add audio files to your device storage and run a library scan.",
                    style = Eclipse.type.body,
                    color = colors.textSecondary,
                    textAlign = TextAlign.Center,
                )
                Spacer(modifier = Modifier.height(18.dp))
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(14.dp))
                        .background(colors.accentFill)
                        .border(1.dp, colors.accent.copy(alpha = 0.45f), RoundedCornerShape(14.dp))
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                            onClick = onRescan,
                        )
                        .padding(horizontal = 20.dp, vertical = 10.dp),
                ) {
                    EclipseText(
                        text = "Rescan Library",
                        style = Eclipse.type.cardTitle,
                        color = colors.onAccentFill,
                    )
                }
            }
        }
    }
}
