package com.lunaria.music.eclipse.data

import com.lunaria.core.audioengine.BiquadDspEngine
import com.lunaria.core.model.AlbumSummary
import com.lunaria.core.model.ArtistSummary
import com.lunaria.core.model.AudioSpec
import com.lunaria.core.model.EqualizerSettings
import com.lunaria.core.model.FolderFilterConfig
import com.lunaria.core.model.FolderSummary
import com.lunaria.core.model.ParsedLyrics
import com.lunaria.core.model.Track
import java.util.Locale
import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.roundToInt

enum class EclipseDockTab {
    LIBRARY,
    FOLDERS,
    EQUALIZER,
    SEARCH,
}

enum class EclipseLibrarySubTab {
    SONGS,
    ALBUMS,
    ARTISTS,
    FAVORITES,
}

sealed interface EclipseDetailTarget {
    data class Album(val album: AlbumSummary) : EclipseDetailTarget
    data class Artist(val artist: ArtistSummary) : EclipseDetailTarget
    data class Folder(val folder: FolderSummary) : EclipseDetailTarget
}

data class EclipseLyricsUiState(
    val trackId: Long? = null,
    val isLoading: Boolean = false,
    val lyrics: ParsedLyrics? = null,
)

data class EclipseSearchResults(
    val tracks: List<Track> = emptyList(),
    val albums: List<AlbumSummary> = emptyList(),
    val artists: List<ArtistSummary> = emptyList(),
    val folders: List<FolderSummary> = emptyList(),
) {
    val isEmpty: Boolean
        get() = tracks.isEmpty() && albums.isEmpty() && artists.isEmpty() && folders.isEmpty()
}

/** Pure filtering, formatting, and acoustic Bode curve sampling helpers for Lunaria Eclipse. */
object EclipseLibraryHelpers {

    fun tracksForDetail(tracks: List<Track>, detail: EclipseDetailTarget): List<Track> = when (detail) {
        is EclipseDetailTarget.Album -> tracks
            .filter { it.albumId == detail.album.id }
            .sortedWith(compareBy({ it.discNumber }, { it.trackNumber }, { it.title.lowercase(Locale.ROOT) }))

        is EclipseDetailTarget.Artist -> tracks
            .filter {
                it.albumArtist.ifBlank { it.artist }.trim().ifEmpty { "Unknown Artist" }
                    .equals(detail.artist.name, ignoreCase = true)
            }
            .sortedWith(compareBy({ it.album.lowercase(Locale.ROOT) }, { it.discNumber }, { it.trackNumber }))

        is EclipseDetailTarget.Folder -> {
            val targetPath = detail.folder.path
            val normalizedTarget = if (targetPath == "Root") "" else FolderFilterConfig.normalizeFolderPath(targetPath)
            tracks.filter { track ->
                val folder = FolderFilterConfig.normalizeFolderPath(track.folderPath)
                if (normalizedTarget.isEmpty()) folder.isEmpty() else folder.equals(normalizedTarget, ignoreCase = true)
            }.sortedWith(compareBy({ it.discNumber }, { it.trackNumber }, { it.title.lowercase(Locale.ROOT) }))
        }
    }

    fun favoriteTracks(tracks: List<Track>): List<Track> = tracks.filter { it.isFavorite }

    fun searchAll(
        tracks: List<Track>,
        albums: List<AlbumSummary>,
        artists: List<ArtistSummary>,
        folders: List<FolderSummary>,
        query: String,
    ): EclipseSearchResults {
        val trimmed = query.trim()
        if (trimmed.isEmpty()) return EclipseSearchResults()
        return EclipseSearchResults(
            tracks = tracks.filter {
                it.title.contains(trimmed, ignoreCase = true) ||
                    it.artist.contains(trimmed, ignoreCase = true) ||
                    it.album.contains(trimmed, ignoreCase = true) ||
                    it.fileName.contains(trimmed, ignoreCase = true)
            },
            albums = albums.filter {
                it.title.contains(trimmed, ignoreCase = true) ||
                    it.artist.contains(trimmed, ignoreCase = true)
            },
            artists = artists.filter { it.name.contains(trimmed, ignoreCase = true) },
            folders = folders.filter {
                it.displayName.contains(trimmed, ignoreCase = true) ||
                    it.path.contains(trimmed, ignoreCase = true)
            },
        )
    }

    fun formatDurationMs(durationMs: Long): String {
        val totalSeconds = durationMs.coerceAtLeast(0L) / 1_000L
        val hours = totalSeconds / 3_600L
        val minutes = (totalSeconds % 3_600L) / 60L
        val seconds = totalSeconds % 60L
        return if (hours > 0L) {
            String.format(Locale.US, "%d:%02d:%02d", hours, minutes, seconds)
        } else {
            String.format(Locale.US, "%d:%02d", minutes, seconds)
        }
    }

    fun formatCompactCodec(spec: AudioSpec): String =
        spec.codec.trim().ifEmpty { "AUDIO" }.uppercase(Locale.ROOT)

    fun formatAudioSpec(spec: AudioSpec): String {
        if (spec.isLossless) return spec.formatQualitySummary()
        val codec = formatCompactCodec(spec)
        return if (spec.bitrateKbps > 0) "$codec • ${spec.bitrateKbps} kbps" else codec
    }

    fun sampleBodeCurveDb(
        settings: EqualizerSettings,
        samplePoints: Int = 48,
    ): List<Pair<Double, Double>> {
        val count = samplePoints.coerceAtLeast(8)
        val engine = BiquadDspEngine()
        engine.configure(sampleRateHz = 48_000, channelCount = 2)
        engine.updateSettings(settings = settings, bypassed = !settings.enabled)
        val minFreq = 20.0
        val maxFreq = 20_000.0
        val ratio = maxFreq / minFreq
        return List(count) { i ->
            val fraction = i.toDouble() / (count - 1).toDouble()
            val freqHz = minFreq * ratio.pow(fraction)
            val gainDb = engine.computeMagnitudeResponseDb(freqHz)
            freqHz to gainDb
        }
    }

    /** Fader readout: whole dB values stay compact ("+3", "0"), half steps keep their decimal ("+3.5"). */
    fun formatFaderDb(gainDb: Float): String {
        val halfSteps = (gainDb * 2f).roundToInt()
        if (halfSteps == 0) return "0"
        val sign = if (halfSteps > 0) "+" else "-"
        val magnitude = abs(halfSteps)
        return if (magnitude % 2 == 0) "$sign${magnitude / 2}" else "$sign${magnitude / 2}.5"
    }

    /** Spoken fader value, e.g. "plus 3.5 decibels". */
    fun describeFaderDb(gainDb: Float): String {
        val halfSteps = (gainDb * 2f).roundToInt()
        if (halfSteps == 0) return "0 decibels"
        val magnitude = abs(halfSteps)
        val number = if (magnitude % 2 == 0) "${magnitude / 2}" else "${magnitude / 2}.5"
        return if (halfSteps > 0) "plus $number decibels" else "minus $number decibels"
    }

    /**
     * Maps a touch [y] inside a fader of [heightPx] to a gain snapped to 0.5 dB. [trackInsetPx] is the
     * empty space drawn above and below the track, so the value under the finger matches the thumb.
     */
    fun faderGainFromY(
        y: Float,
        heightPx: Float,
        trackInsetPx: Float,
        minDb: Float = EqualizerSettings.MIN_GAIN_DB,
        maxDb: Float = EqualizerSettings.MAX_GAIN_DB,
    ): Float {
        val usable = (heightPx - trackInsetPx * 2f).coerceAtLeast(1f)
        val norm = (1f - (y - trackInsetPx) / usable).coerceIn(0f, 1f)
        return snapHalfDb(minDb + norm * (maxDb - minDb)).coerceIn(minDb, maxDb)
    }

    fun snapHalfDb(gainDb: Float): Float = (gainDb * 2f).roundToInt() / 2f
}
