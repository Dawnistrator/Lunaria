package com.lunaria.music.eclipse.ui.screens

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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.lunaria.core.model.AlbumSummary
import com.lunaria.core.model.ArtistSummary
import com.lunaria.core.model.FolderSummary
import com.lunaria.core.model.Track
import com.lunaria.music.eclipse.R
import com.lunaria.music.eclipse.data.EclipseLibraryHelpers
import com.lunaria.music.eclipse.theme.Eclipse
import com.lunaria.music.eclipse.ui.components.EclipseArtwork
import com.lunaria.music.eclipse.ui.components.EclipseGlassSurface
import com.lunaria.music.eclipse.ui.components.EclipseIcon
import com.lunaria.music.eclipse.ui.components.EclipseIconButton
import com.lunaria.music.eclipse.ui.components.EclipseText

@Composable
fun EclipseSearchScreen(
    query: String,
    tracks: List<Track>,
    albums: List<AlbumSummary>,
    artists: List<ArtistSummary>,
    folders: List<FolderSummary>,
    activeTrackId: Long?,
    bottomPadding: Dp,
    onQueryChange: (String) -> Unit,
    onPlayTracks: (List<Track>, Int) -> Unit,
    onOpenAlbum: (AlbumSummary) -> Unit,
    onOpenArtist: (ArtistSummary) -> Unit,
    onOpenFolder: (FolderSummary) -> Unit,
    onToggleFavorite: (Track) -> Unit,
) {
    val colors = Eclipse.colors
    val results = remember(tracks, albums, artists, folders, query) {
        EclipseLibraryHelpers.searchAll(tracks, albums, artists, folders, query)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding(),
    ) {
        EclipseText(
            text = "Search",
            style = Eclipse.type.displayTitle,
            color = colors.textPrimary,
            modifier = Modifier.padding(horizontal = 20.dp, vertical = 14.dp),
        )

        EclipseGlassSurface(
            shape = RoundedCornerShape(16.dp),
            elevated = true,
            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                EclipseIcon(
                    resId = R.drawable.ic_search,
                    contentDescription = null,
                    tint = colors.textMuted,
                    modifier = Modifier.size(18.dp),
                )
                Box(modifier = Modifier.weight(1f)) {
                    if (query.isEmpty()) {
                        EclipseText(
                            text = "Songs, artists, albums, folders...",
                            style = Eclipse.type.body,
                            color = colors.textMuted,
                        )
                    }
                    BasicTextField(
                        value = query,
                        onValueChange = onQueryChange,
                        singleLine = true,
                        textStyle = Eclipse.type.body.copy(color = colors.textPrimary),
                        cursorBrush = SolidColor(colors.accent),
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                if (query.isNotEmpty()) {
                    EclipseIconButton(
                        resId = R.drawable.ic_close,
                        contentDescription = "Clear search",
                        tint = colors.textMuted,
                        onClick = { onQueryChange("") },
                        size = 28.dp,
                        iconSize = 16.dp,
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(12.dp))

        if (query.isBlank()) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 24.dp, vertical = 28.dp),
                contentAlignment = Alignment.TopCenter,
            ) {
                EclipseText(
                    text = "Search across ${tracks.size} local tracks offline.",
                    style = Eclipse.type.body,
                    color = colors.textMuted,
                )
            }
        } else if (results.isEmpty) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 24.dp, vertical = 28.dp),
                contentAlignment = Alignment.TopCenter,
            ) {
                EclipseText(
                    text = "No matches for \"$query\"",
                    style = Eclipse.type.body,
                    color = colors.textSecondary,
                )
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = bottomPadding),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (results.tracks.isNotEmpty()) {
                    item { SectionLabel("SONGS (${results.tracks.size})") }
                    itemsIndexed(results.tracks, key = { _, t -> "t_${t.id}" }) { idx, track ->
                        EclipseTrackRow(
                            track = track,
                            isActive = track.id == activeTrackId,
                            onClick = { onPlayTracks(results.tracks, idx) },
                            onToggleFavorite = { onToggleFavorite(track) },
                        )
                    }
                }
                if (results.albums.isNotEmpty()) {
                    item { SectionLabel("ALBUMS (${results.albums.size})") }
                    items(results.albums, key = { "al_${it.id}" }) { album ->
                        EclipseGlassSurface(
                            shape = RoundedCornerShape(16.dp),
                            contentPadding = PaddingValues(10.dp),
                            onClick = { onOpenAlbum(album) },
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                EclipseArtwork(album.artworkUri, 44.dp, 10.dp, album.title)
                                Column(modifier = Modifier.weight(1f)) {
                                    EclipseText(album.title, style = Eclipse.type.cardTitle, maxLines = 1)
                                    EclipseText("${album.artist} • ${album.trackCount} tracks", style = Eclipse.type.caption, color = colors.textSecondary, maxLines = 1)
                                }
                            }
                        }
                    }
                }
                if (results.artists.isNotEmpty()) {
                    item { SectionLabel("ARTISTS (${results.artists.size})") }
                    items(results.artists, key = { "ar_${it.name}" }) { artist ->
                        EclipseArtistRow(artist = artist, onClick = { onOpenArtist(artist) })
                    }
                }
                if (results.folders.isNotEmpty()) {
                    item { SectionLabel("FOLDERS (${results.folders.size})") }
                    items(results.folders, key = { "f_${it.path}" }) { folder ->
                        EclipseFolderRow(folder = folder, onClick = { onOpenFolder(folder) })
                    }
                }
            }
        }
    }
}

@Composable
private fun SectionLabel(text: String) {
    EclipseText(
        text = text,
        style = Eclipse.type.monoBadge,
        color = Eclipse.colors.accent,
        modifier = Modifier.padding(top = 6.dp, bottom = 2.dp, start = 4.dp),
    )
}
