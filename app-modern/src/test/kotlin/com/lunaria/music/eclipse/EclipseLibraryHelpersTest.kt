package com.lunaria.music.eclipse

import com.lunaria.core.model.AlbumSummary
import com.lunaria.core.model.ArtistSummary
import com.lunaria.core.model.AudioSpec
import com.lunaria.core.model.EqualizerSettings
import com.lunaria.core.model.FolderSummary
import com.lunaria.core.model.Track
import com.lunaria.music.eclipse.data.EclipseDetailTarget
import com.lunaria.music.eclipse.data.EclipseLibraryHelpers
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class EclipseLibraryHelpersTest {

    @Test
    fun tracksForDetail_filtersAndSortsAlbumArtistAndFolder() {
        val tracks = listOf(
            sampleTrack(id = 1, title = "B", albumId = 100L, artist = "Nujabes", folder = "Music/LoFi", disc = 1, number = 2),
            sampleTrack(id = 2, title = "A", albumId = 100L, artist = "Nujabes", folder = "Music/LoFi/", disc = 1, number = 1),
            sampleTrack(id = 3, title = "RootOne", albumId = 200L, artist = "Yoko", folder = "", disc = 1, number = 1, favorite = true),
        )

        val albumTarget = EclipseDetailTarget.Album(AlbumSummary(100L, "Modal Soul", "Nujabes", 2005, 2, null, true))
        assertEquals(listOf(2L, 1L), EclipseLibraryHelpers.tracksForDetail(tracks, albumTarget).map { it.id })

        val artistTarget = EclipseDetailTarget.Artist(ArtistSummary("yoko", 1, 1, null))
        assertEquals(listOf(3L), EclipseLibraryHelpers.tracksForDetail(tracks, artistTarget).map { it.id })

        val folderTarget = EclipseDetailTarget.Folder(FolderSummary("Root", "Root", 1, 200_000L))
        assertEquals(listOf(3L), EclipseLibraryHelpers.tracksForDetail(tracks, folderTarget).map { it.id })

        assertEquals(listOf(3L), EclipseLibraryHelpers.favoriteTracks(tracks).map { it.id })
    }

    @Test
    fun searchAll_matchesTracksAlbumsArtistsAndFolders() {
        val tracks = listOf(sampleTrack(id = 1, title = "Feather", artist = "Nujabes", album = "Modal Soul", folder = "Music/FLAC"))
        val albums = listOf(AlbumSummary(100L, "Modal Soul", "Nujabes", 2005, 1, null, true))
        val artists = listOf(ArtistSummary("Nujabes", 1, 1, null))
        val folders = listOf(FolderSummary("Music/FLAC", "FLAC", 1, 180_000L))

        val result = EclipseLibraryHelpers.searchAll(tracks, albums, artists, folders, "modal")
        assertEquals(1, result.tracks.size)
        assertEquals(1, result.albums.size)
        assertEquals(0, result.artists.size)
        assertEquals(0, result.folders.size)

        assertTrue(EclipseLibraryHelpers.searchAll(tracks, albums, artists, folders, "   ").isEmpty)
    }

    @Test
    fun sampleBodeCurveDb_reflectsFlatBypassAndBassBoost() {
        val bypassed = EclipseLibraryHelpers.sampleBodeCurveDb(EqualizerSettings(enabled = false, bandGainsDb = List(10) { 6f }))
        assertTrue(bypassed.all { (_, db) -> kotlin.math.abs(db) < 0.01 })

        val bassBoost = EqualizerSettings(
            enabled = true,
            bandGainsDb = listOf(6f, 4f, 0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f),
        )
        val curve = EclipseLibraryHelpers.sampleBodeCurveDb(bassBoost, samplePoints = 32)
        val lowBand = curve.first { (freq, _) -> freq >= 30.0 }.second
        val highBand = curve.last().second
        assertTrue("Expected positive gain around 31 Hz, got $lowBand", lowBand > 4.0)
        assertTrue("Expected near-0 gain around 20 kHz, got $highBand", kotlin.math.abs(highBand) < 0.5)
    }

    @Test
    fun formatHelpers_formatDurationsAndAudioSpecs() {
        assertEquals("0:00", EclipseLibraryHelpers.formatDurationMs(0L))
        assertEquals("1:01:05", EclipseLibraryHelpers.formatDurationMs(3_665_000L))
        val flac = AudioSpec("FLAC", 24, 192_000, 4600, 2, true)
        assertEquals("FLAC • 24-bit / 192 kHz", EclipseLibraryHelpers.formatAudioSpec(flac))
        val mp3 = AudioSpec("mp3", 16, 44_100, 320, 2, false)
        assertEquals("MP3 • 320 kbps", EclipseLibraryHelpers.formatAudioSpec(mp3))
    }

    private fun sampleTrack(
        id: Long,
        title: String,
        albumId: Long = 10L,
        artist: String = "Artist",
        album: String = "Album",
        folder: String = "Music",
        disc: Int = 1,
        number: Int = 1,
        favorite: Boolean = false,
    ): Track = Track(
        id = id,
        contentUri = "content://media/external/audio/media/$id",
        title = title,
        artist = artist,
        album = album,
        albumArtist = artist,
        albumId = albumId,
        durationMs = 200_000L,
        trackNumber = number,
        discNumber = disc,
        year = 2024,
        genre = "Jazz",
        folderPath = folder,
        fileName = "track.flac",
        mimeType = "audio/flac",
        audioSpec = AudioSpec("FLAC", 24, 96_000, 3100, 2, true),
        artworkUri = null,
        isFavorite = favorite,
        dateAddedSeconds = 1_700_000_000L,
    )
}
