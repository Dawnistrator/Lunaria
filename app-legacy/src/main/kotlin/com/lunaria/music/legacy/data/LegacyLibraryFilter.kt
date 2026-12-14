package com.lunaria.music.legacy.data

import com.lunaria.core.model.AudioSpec
import com.lunaria.core.model.FolderFilterConfig
import com.lunaria.core.model.FolderSummary
import com.lunaria.core.model.Track
import java.util.Locale

enum class LegacyTab {
    SONGS,
    FOLDERS,
}

/** Pure filtering and formatting helpers for Lunaria Classic's minimalist browser. */
object LegacyLibraryFilter {

    fun filterTracks(
        tracks: List<Track>,
        query: String,
        selectedFolderPath: String?,
    ): List<Track> {
        val folderTracks = if (selectedFolderPath == null) {
            tracks
        } else {
            val normalizedSelected = if (selectedFolderPath == "Root") {
                ""
            } else {
                FolderFilterConfig.normalizeFolderPath(selectedFolderPath)
            }
            tracks.filter { track ->
                val trackFolder = FolderFilterConfig.normalizeFolderPath(track.folderPath)
                if (normalizedSelected.isEmpty()) {
                    trackFolder.isEmpty()
                } else {
                    trackFolder.equals(normalizedSelected, ignoreCase = true)
                }
            }.sortedWith(
                compareBy(
                    { it.discNumber },
                    { it.trackNumber },
                    { it.title.lowercase(Locale.ROOT) },
                ),
            )
        }

        val trimmed = query.trim()
        if (trimmed.isEmpty()) return folderTracks

        return folderTracks.filter { track ->
            track.title.contains(trimmed, ignoreCase = true) ||
                track.artist.contains(trimmed, ignoreCase = true) ||
                track.album.contains(trimmed, ignoreCase = true) ||
                track.fileName.contains(trimmed, ignoreCase = true)
        }
    }

    fun filterFolders(
        folders: List<FolderSummary>,
        query: String,
    ): List<FolderSummary> {
        val trimmed = query.trim()
        if (trimmed.isEmpty()) return folders
        return folders.filter { folder ->
            folder.displayName.contains(trimmed, ignoreCase = true) ||
                folder.path.contains(trimmed, ignoreCase = true)
        }
    }

    fun formatDurationMs(durationMs: Long): String {
        val totalSeconds = (durationMs.coerceAtLeast(0L) / 1_000L)
        val hours = totalSeconds / 3_600L
        val minutes = (totalSeconds % 3_600L) / 60L
        val seconds = totalSeconds % 60L
        return if (hours > 0L) {
            String.format(Locale.US, "%d:%02d:%02d", hours, minutes, seconds)
        } else {
            String.format(Locale.US, "%d:%02d", minutes, seconds)
        }
    }

    fun formatCompactCodecBadge(spec: AudioSpec): String =
        spec.codec.trim().ifEmpty { "AUDIO" }.uppercase(Locale.ROOT)

    fun formatDetailedAudioSpec(spec: AudioSpec): String {
        if (spec.isLossless) {
            return spec.formatQualitySummary()
        }
        val codecLabel = formatCompactCodecBadge(spec)
        return if (spec.bitrateKbps > 0) {
            "$codecLabel • ${spec.bitrateKbps} kbps"
        } else {
            codecLabel
        }
    }
}
