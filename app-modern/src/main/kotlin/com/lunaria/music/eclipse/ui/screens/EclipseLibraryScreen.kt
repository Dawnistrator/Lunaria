package com.lunaria.music.eclipse.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.lunaria.core.mediascanner.scanner.ScanStatus
import com.lunaria.core.model.AlbumSummary
import com.lunaria.core.model.ArtistSummary
import com.lunaria.core.model.FolderSummary
import com.lunaria.core.model.Track
import com.lunaria.music.eclipse.R
import com.lunaria.music.eclipse.data.EclipseDetailTarget
import com.lunaria.music.eclipse.data.EclipseLibraryHelpers
import com.lunaria.music.eclipse.data.EclipseLibrarySubTab
import com.lunaria.music.eclipse.theme.Eclipse
import com.lunaria.music.eclipse.ui.components.EclipseArtwork
import com.lunaria.music.eclipse.ui.components.EclipseGlassSurface
import com.lunaria.music.eclipse.ui.components.EclipseIcon
import com.lunaria.music.eclipse.ui.components.EclipseIconButton
import com.lunaria.music.eclipse.ui.components.EclipsePillTab
import com.lunaria.music.eclipse.ui.components.EclipseText

@Composable
fun EclipseLibraryScreen(
    tracks: List<Track>,
    albums: List<AlbumSummary>,
    artists: List<ArtistSummary>,
    activeSubTab: EclipseLibrarySubTab,
    activeTrackId: Long?,
    scanState: ScanStatus,
    bottomPadding: Dp,
    onSelectSubTab: (EclipseLibrarySubTab) -> Unit,
    onRescan: () -> Unit,
    onPlayTracks: (List<Track>, Int) -> Unit,
    onOpenAlbum: (AlbumSummary) -> Unit,
    onOpenArtist: (ArtistSummary) -> Unit,
    onToggleFavorite: (Track) -> Unit,
) {
    val colors = Eclipse.colors
    val favorites = remember(tracks) { EclipseLibraryHelpers.favoriteTracks(tracks) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                EclipseText(
                    text = "Lunaria Eclipse",
                    style = Eclipse.type.displayTitle,
                    color = colors.textPrimary,
                )
                EclipseText(
                    text = "${tracks.size} tracks • ${albums.size} albums",
                    style = Eclipse.type.monoReadout,
                    color = colors.textMuted,
                    modifier = Modifier.padding(top = 2.dp),
                )
            }
            EclipseIconButton(
                resId = R.drawable.ic_refresh,
                contentDescription = "Rescan library",
                onClick = onRescan,
                tint = colors.textSecondary,
            )
        }

        if (scanState is ScanStatus.Scanning) {
            EclipseScanRibbon(scanState = scanState)
        }

        LazyRow(
            contentPadding = PaddingValues(horizontal = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.padding(bottom = 12.dp),
        ) {
            item {
                EclipsePillTab(
                    label = "Songs",
                    selected = activeSubTab == EclipseLibrarySubTab.SONGS,
                    onClick = { onSelectSubTab(EclipseLibrarySubTab.SONGS) },
                )
            }
            item {
                EclipsePillTab(
                    label = "Albums",
                    selected = activeSubTab == EclipseLibrarySubTab.ALBUMS,
                    onClick = { onSelectSubTab(EclipseLibrarySubTab.ALBUMS) },
                )
            }
            item {
                EclipsePillTab(
                    label = "Artists",
                    selected = activeSubTab == EclipseLibrarySubTab.ARTISTS,
                    onClick = { onSelectSubTab(EclipseLibrarySubTab.ARTISTS) },
                )
            }
            item {
                EclipsePillTab(
                    label = "Favorites",
                    selected = activeSubTab == EclipseLibrarySubTab.FAVORITES,
                    onClick = { onSelectSubTab(EclipseLibrarySubTab.FAVORITES) },
                )
            }
        }

        when (activeSubTab) {
            EclipseLibrarySubTab.SONGS -> {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = bottomPadding),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    itemsIndexed(tracks, key = { _, t -> t.id }) { idx, track ->
                        EclipseTrackRow(
                            track = track,
                            isActive = track.id == activeTrackId,
                            onClick = { onPlayTracks(tracks, idx) },
                            onToggleFavorite = { onToggleFavorite(track) },
                        )
                    }
                }
            }

            EclipseLibrarySubTab.ALBUMS -> {
                LazyVerticalGrid(
                    columns = GridCells.Fixed(2),
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = bottomPadding),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(albums, key = { it.id }) { album ->
                        EclipseAlbumCard(album = album, onClick = { onOpenAlbum(album) })
                    }
                }
            }

            EclipseLibrarySubTab.ARTISTS -> {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = bottomPadding),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    items(artists, key = { it.name }) { artist ->
                        EclipseArtistRow(artist = artist, onClick = { onOpenArtist(artist) })
                    }
                }
            }

            EclipseLibrarySubTab.FAVORITES -> {
                if (favorites.isEmpty()) {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(horizontal = 32.dp, vertical = 48.dp),
                        contentAlignment = Alignment.TopCenter,
                    ) {
                        EclipseGlassSurface(
                            contentPadding = PaddingValues(20.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                EclipseText(
                                    text = "No favorites yet",
                                    style = Eclipse.type.sectionTitle,
                                    color = colors.textPrimary,
                                )
                                EclipseText(
                                    text = "Tap the heart on any track to pin it here.",
                                    style = Eclipse.type.body,
                                    color = colors.textSecondary,
                                    modifier = Modifier.padding(top = 6.dp),
                                )
                            }
                        }
                    }
                } else {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = bottomPadding),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        itemsIndexed(favorites, key = { _, t -> t.id }) { idx, track ->
                            EclipseTrackRow(
                                track = track,
                                isActive = track.id == activeTrackId,
                                onClick = { onPlayTracks(favorites, idx) },
                                onToggleFavorite = { onToggleFavorite(track) },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun EclipseDetailScreen(
    detail: EclipseDetailTarget,
    allTracks: List<Track>,
    activeTrackId: Long?,
    bottomPadding: Dp,
    onBack: () -> Unit,
    onPlayTracks: (List<Track>, Int) -> Unit,
    onToggleFavorite: (Track) -> Unit,
) {
    val colors = Eclipse.colors
    val detailTracks = remember(detail, allTracks) { EclipseLibraryHelpers.tracksForDetail(allTracks, detail) }
    val title = when (detail) {
        is EclipseDetailTarget.Album -> detail.album.title
        is EclipseDetailTarget.Artist -> detail.artist.name
        is EclipseDetailTarget.Folder -> detail.folder.displayName
    }
    val subtitle = when (detail) {
        is EclipseDetailTarget.Album -> "${detail.album.artist} • ${detailTracks.size} tracks"
        is EclipseDetailTarget.Artist -> "${detail.artist.albumCount} albums • ${detailTracks.size} tracks"
        is EclipseDetailTarget.Folder -> detail.folder.path
    }
    val artworkUri = when (detail) {
        is EclipseDetailTarget.Album -> detail.album.artworkUri
        is EclipseDetailTarget.Artist -> detail.artist.artworkUri
        is EclipseDetailTarget.Folder -> detailTracks.firstNotNullOfOrNull { it.artworkUri }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            EclipseIconButton(
                resId = R.drawable.ic_arrow_back,
                contentDescription = "Back",
                onClick = onBack,
            )
            Spacer(modifier = Modifier.width(4.dp))
            EclipseText(
                text = title,
                style = Eclipse.type.sectionTitle,
                color = colors.textPrimary,
                maxLines = 1,
                modifier = Modifier.weight(1f),
            )
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = bottomPadding),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            item {
                EclipseGlassSurface(
                    elevated = true,
                    contentPadding = PaddingValues(16.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        EclipseArtwork(
                            artworkUri = artworkUri,
                            size = 84.dp,
                            cornerRadius = 14.dp,
                            contentDescription = title,
                        )
                        Column(modifier = Modifier.weight(1f)) {
                            EclipseText(
                                text = title,
                                style = Eclipse.type.screenTitle,
                                color = colors.textPrimary,
                                maxLines = 2,
                            )
                            EclipseText(
                                text = subtitle,
                                style = Eclipse.type.monoReadout,
                                color = colors.textSecondary,
                                maxLines = 1,
                                modifier = Modifier.padding(top = 4.dp),
                            )
                            Spacer(modifier = Modifier.height(10.dp))
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(colors.accentFill)
                                    .border(1.dp, colors.accent.copy(alpha = 0.45f), RoundedCornerShape(12.dp))
                                    .clickable(
                                        interactionSource = remember { MutableInteractionSource() },
                                        indication = null,
                                        onClick = { if (detailTracks.isNotEmpty()) onPlayTracks(detailTracks, 0) },
                                    )
                                    .padding(horizontal = 14.dp, vertical = 8.dp),
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    EclipseIcon(
                                        resId = R.drawable.ic_play_arrow,
                                        contentDescription = null,
                                        tint = colors.onAccentFill,
                                        modifier = Modifier.size(16.dp),
                                    )
                                    EclipseText(
                                        text = "Play All",
                                        style = Eclipse.type.caption.copy(fontWeight = FontWeight.Medium),
                                        color = colors.onAccentFill,
                                    )
                                }
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(4.dp))
            }

            itemsIndexed(detailTracks, key = { _, t -> t.id }) { idx, track ->
                EclipseTrackRow(
                    track = track,
                    isActive = track.id == activeTrackId,
                    onClick = { onPlayTracks(detailTracks, idx) },
                    onToggleFavorite = { onToggleFavorite(track) },
                )
            }
        }
    }
}

@Composable
fun EclipseTrackRow(
    track: Track,
    isActive: Boolean,
    onClick: () -> Unit,
    onToggleFavorite: (() -> Unit)? = null,
) {
    val colors = Eclipse.colors
    EclipseGlassSurface(
        shape = RoundedCornerShape(16.dp),
        elevated = isActive,
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            EclipseArtwork(
                artworkUri = track.artworkUri,
                size = 46.dp,
                cornerRadius = 10.dp,
                contentDescription = track.title,
            )

            Column(modifier = Modifier.weight(1f)) {
                EclipseText(
                    text = track.title,
                    style = Eclipse.type.cardTitle,
                    color = if (isActive) colors.accent else colors.textPrimary,
                    maxLines = 1,
                )
                EclipseText(
                    text = "${track.artist} • ${track.album}",
                    style = Eclipse.type.caption,
                    color = colors.textSecondary,
                    maxLines = 1,
                    modifier = Modifier.padding(top = 2.dp),
                )
            }

            Column(
                horizontalAlignment = Alignment.End,
                verticalArrangement = Arrangement.spacedBy(3.dp),
            ) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(colors.glassElevated)
                        .border(1.dp, colors.glassBorderTop, RoundedCornerShape(6.dp))
                        .padding(horizontal = 6.dp, vertical = 2.dp),
                ) {
                    EclipseText(
                        text = EclipseLibraryHelpers.formatCompactCodec(track.audioSpec),
                        style = Eclipse.type.monoBadge,
                        color = if (track.audioSpec.isHiRes) colors.accent else colors.textSecondary,
                    )
                }
                EclipseText(
                    text = EclipseLibraryHelpers.formatDurationMs(track.durationMs),
                    style = Eclipse.type.monoReadout,
                    color = colors.textMuted,
                )
            }

            if (onToggleFavorite != null) {
                EclipseIconButton(
                    resId = if (track.isFavorite) R.drawable.ic_favorite_filled else R.drawable.ic_favorite_outlined,
                    contentDescription = "Toggle favorite",
                    tint = if (track.isFavorite) colors.accent else colors.textMuted,
                    onClick = onToggleFavorite,
                    size = 36.dp,
                    iconSize = 18.dp,
                )
            }
        }
    }
}

@Composable
fun EclipseAlbumCard(
    album: AlbumSummary,
    onClick: () -> Unit,
) {
    val colors = Eclipse.colors
    EclipseGlassSurface(
        shape = RoundedCornerShape(18.dp),
        contentPadding = PaddingValues(12.dp),
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(142.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(colors.glassElevated),
                contentAlignment = Alignment.Center,
            ) {
                EclipseArtwork(
                    artworkUri = album.artworkUri,
                    size = 142.dp,
                    cornerRadius = 12.dp,
                    contentDescription = album.title,
                    modifier = Modifier.fillMaxSize(),
                )
                if (album.hasHiRes) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .padding(8.dp)
                            .clip(RoundedCornerShape(6.dp))
                            .background(colors.canvas.copy(alpha = 0.78f))
                            .border(1.dp, colors.accent.copy(alpha = 0.5f), RoundedCornerShape(6.dp))
                            .padding(horizontal = 6.dp, vertical = 2.dp),
                    ) {
                        EclipseText(
                            text = "HI-RES",
                            style = Eclipse.type.monoBadge,
                            color = colors.accent,
                        )
                    }
                }
            }
            Spacer(modifier = Modifier.height(10.dp))
            EclipseText(
                text = album.title,
                style = Eclipse.type.cardTitle,
                color = colors.textPrimary,
                maxLines = 1,
            )
            EclipseText(
                text = "${album.artist} • ${album.trackCount} tracks",
                style = Eclipse.type.caption,
                color = colors.textSecondary,
                maxLines = 1,
                modifier = Modifier.padding(top = 2.dp),
            )
        }
    }
}

@Composable
fun EclipseArtistRow(
    artist: ArtistSummary,
    onClick: () -> Unit,
) {
    val colors = Eclipse.colors
    EclipseGlassSurface(
        shape = RoundedCornerShape(16.dp),
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Box(
                modifier = Modifier
                    .size(44.dp)
                    .clip(CircleShape)
                    .background(colors.glassElevated)
                    .border(1.dp, colors.glassBorderTop, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                EclipseIcon(
                    resId = R.drawable.ic_person,
                    contentDescription = null,
                    tint = colors.accent,
                    modifier = Modifier.size(20.dp),
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                EclipseText(
                    text = artist.name,
                    style = Eclipse.type.cardTitle,
                    color = colors.textPrimary,
                    maxLines = 1,
                )
                EclipseText(
                    text = "${artist.albumCount} albums • ${artist.trackCount} tracks",
                    style = Eclipse.type.monoReadout,
                    color = colors.textSecondary,
                    maxLines = 1,
                    modifier = Modifier.padding(top = 2.dp),
                )
            }
        }
    }
}

@Composable
fun EclipseFolderRow(
    folder: FolderSummary,
    onClick: () -> Unit,
) {
    val colors = Eclipse.colors
    EclipseGlassSurface(
        shape = RoundedCornerShape(16.dp),
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Box(
                modifier = Modifier
                    .size(42.dp)
                    .clip(RoundedCornerShape(11.dp))
                    .background(colors.glassElevated)
                    .border(1.dp, colors.glassBorderTop, RoundedCornerShape(11.dp)),
                contentAlignment = Alignment.Center,
            ) {
                EclipseIcon(
                    resId = R.drawable.ic_folder,
                    contentDescription = null,
                    tint = colors.accent,
                    modifier = Modifier.size(20.dp),
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                EclipseText(
                    text = folder.displayName,
                    style = Eclipse.type.cardTitle,
                    color = colors.textPrimary,
                    maxLines = 1,
                )
                EclipseText(
                    text = folder.path,
                    style = Eclipse.type.monoReadout,
                    color = colors.textMuted,
                    maxLines = 1,
                    modifier = Modifier.padding(top = 2.dp),
                )
            }
            Column(horizontalAlignment = Alignment.End) {
                EclipseText(
                    text = if (folder.trackCount == 1) "1 track" else "${folder.trackCount} tracks",
                    style = Eclipse.type.monoReadout,
                    color = colors.textSecondary,
                )
                EclipseText(
                    text = EclipseLibraryHelpers.formatDurationMs(folder.totalDurationMs),
                    style = Eclipse.type.monoBadge,
                    color = colors.textMuted,
                    modifier = Modifier.padding(top = 2.dp),
                )
            }
        }
    }
}

@Composable
private fun EclipseScanRibbon(scanState: ScanStatus.Scanning) {
    val colors = Eclipse.colors
    val fraction = if (scanState.totalCount > 0) {
        (scanState.indexedCount.toFloat() / scanState.totalCount.toFloat()).coerceIn(0f, 1f)
    } else {
        0f
    }
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 20.dp)
            .padding(bottom = 10.dp),
    ) {
        EclipseText(
            text = if (scanState.totalCount > 0) {
                "Indexing audio (${scanState.indexedCount} / ${scanState.totalCount})"
            } else {
                "Scanning local storage..."
            },
            style = Eclipse.type.monoBadge,
            color = colors.accent,
        )
        Spacer(modifier = Modifier.height(6.dp))
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(3.dp)
                .clip(CircleShape)
                .background(colors.glassElevated),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth(fraction.coerceAtLeast(0.08f))
                    .height(3.dp)
                    .background(colors.accent),
            )
        }
    }
}
