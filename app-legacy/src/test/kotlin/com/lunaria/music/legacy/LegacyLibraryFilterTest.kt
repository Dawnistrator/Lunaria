package com.lunaria.music.legacy

import com.lunaria.core.model.AudioSpec
import com.lunaria.core.model.FolderSummary
import com.lunaria.core.model.Track
import com.lunaria.music.legacy.data.LegacyLibraryFilter
import org.junit.Assert.assertEquals
import org.junit.Test

class LegacyLibraryFilterTest {

    @Test
    fun filterTracks_filtersByFolderAndSortsByDiscAndTrack() {
        val tracks = listOf(
            sampleTrack(id = 1, title = "Second", folder = "Music/Albums", disc = 1, number = 2),
            sampleTrack(id = 2, title = "First", folder = "Music/Albums/", disc = 1, number = 1),
            sampleTrack(id = 3, title = "DiscTwo", folder = "Music\\Albums", disc = 2, number = 1),
            sampleTrack(id = 4, title = "Other", folder = "Podcasts", disc = 1, number = 1),
            sampleTrack(id = 5, title = "RootSong", folder = "", disc = 1, number = 1),
        )

        val albumFolder = LegacyLibraryFilter.filterTracks(tracks, query = "", selectedFolderPath = "Music/Albums")
        assertEquals(listOf(2L, 1L, 3L), albumFolder.map { it.id })

        val rootFolder = LegacyLibraryFilter.filterTracks(tracks, query = "", selectedFolderPath = "Root")
        assertEquals(listOf(5L), rootFolder.map { it.id })
    }

    @Test
    fun filterTracks_matchesQueryAcrossMetadata() {
        val tracks = listOf(
            sampleTrack(id = 1, title = "Nocturne", artist = "Chopin", album = "Piano Works", fileName = "01.flac"),
            sampleTrack(id = 2, title = "Clair de Lune", artist = "Debussy", album = "Suite", fileName = "debussy.wav"),
        )

        assertEquals(listOf(1L), LegacyLibraryFilter.filterTracks(tracks, "chopin", null).map { it.id })
        assertEquals(listOf(2L), LegacyLibraryFilter.filterTracks(tracks, "debussy.wav", null).map { it.id })
    }

    @Test
    fun filterFolders_matchesDisplayNameOrFullPath() {
        val folders = listOf(
            FolderSummary("Music/FLAC", "FLAC", 12, 3_600_000L),
            FolderSummary("Downloads/Audio", "Audio", 3, 180_000L),
        )

        assertEquals(listOf("Music/FLAC"), LegacyLibraryFilter.filterFolders(folders, "flac").map { it.path })
        assertEquals(listOf("Downloads/Audio"), LegacyLibraryFilter.filterFolders(folders, "downloads").map { it.path })
    }

    @Test
    fun formatsDurationsAndCodecSpecs() {
        assertEquals("0:00", LegacyLibraryFilter.formatDurationMs(-500L))
        assertEquals("3:05", LegacyLibraryFilter.formatDurationMs(185_000L))
        assertEquals("1:02:03", LegacyLibraryFilter.formatDurationMs(3_723_000L))

        val flac = AudioSpec("FLAC", bitDepth = 24, sampleRateHz = 96_000, bitrateKbps = 3100, channelCount = 2, isLossless = true)
        assertEquals("FLAC", LegacyLibraryFilter.formatCompactCodecBadge(flac))
        assertEquals("FLAC • 24-bit / 96 kHz", LegacyLibraryFilter.formatDetailedAudioSpec(flac))

        val mp3 = AudioSpec("mp3", bitDepth = 16, sampleRateHz = 44_100, bitrateKbps = 320, channelCount = 2, isLossless = false)
        assertEquals("MP3", LegacyLibraryFilter.formatCompactCodecBadge(mp3))
        assertEquals("MP3 • 320 kbps", LegacyLibraryFilter.formatDetailedAudioSpec(mp3))
    }

    private fun sampleTrack(
        id: Long,
        title: String,
        artist: String = "Artist",
        album: String = "Album",
        folder: String = "Music",
        fileName: String = "song.flac",
        disc: Int = 1,
        number: Int = 1,
    ): Track = Track(
        id = id,
        contentUri = "content://media/external/audio/media/$id",
        title = title,
        artist = artist,
        album = album,
        albumArtist = artist,
        albumId = 10L,
        durationMs = 200_000L,
        trackNumber = number,
        discNumber = disc,
        year = 2024,
        genre = "Classical",
        folderPath = folder,
        fileName = fileName,
        mimeType = "audio/flac",
        audioSpec = AudioSpec("FLAC", 24, 96_000, 2800, 2, true),
        artworkUri = null,
        isFavorite = false,
        dateAddedSeconds = 1_700_000_000L,
    )
}
