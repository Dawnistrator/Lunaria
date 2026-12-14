package com.lunaria.music.legacy

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.lunaria.core.audioengine.LunariaPlaybackController
import com.lunaria.core.database.preferences.LunariaPreferencesDataSource
import com.lunaria.core.database.repository.LocalMusicRepository
import com.lunaria.core.mediascanner.scanner.AudioLibraryScanner
import com.lunaria.core.mediascanner.scanner.MediaStoreObserver
import com.lunaria.core.mediascanner.scanner.ScanStatus
import com.lunaria.core.model.BuiltInEqPresets
import com.lunaria.core.model.EqualizerSettings
import com.lunaria.core.model.FolderSummary
import com.lunaria.core.model.PlaybackState
import com.lunaria.core.model.ReplayGainMode
import com.lunaria.core.model.Track
import com.lunaria.music.legacy.data.LegacyLibraryFilter
import com.lunaria.music.legacy.data.LegacyTab
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

@HiltViewModel
class LegacyMainViewModel @Inject constructor(
    private val localMusicRepository: LocalMusicRepository,
    private val scanner: AudioLibraryScanner,
    private val mediaStoreObserver: MediaStoreObserver,
    private val playbackController: LunariaPlaybackController,
    private val preferencesDataSource: LunariaPreferencesDataSource,
) : ViewModel() {

    private val _activeTab = MutableStateFlow(LegacyTab.SONGS)
    val activeTab: StateFlow<LegacyTab> = _activeTab.asStateFlow()

    private val _selectedFolderPath = MutableStateFlow<String?>(null)
    val selectedFolderPath: StateFlow<String?> = _selectedFolderPath.asStateFlow()

    private val _searchQuery = MutableStateFlow("")
    val searchQuery: StateFlow<String> = _searchQuery.asStateFlow()

    val scanState: StateFlow<ScanStatus> = scanner.scanState

    val playbackState: StateFlow<PlaybackState> = playbackController.playbackState

    val equalizerSettings: StateFlow<EqualizerSettings> = preferencesDataSource.preferences
        .map { it.equalizer }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000),
            initialValue = EqualizerSettings(),
        )

    val displayedTracks: StateFlow<List<Track>> = combine(
        localMusicRepository.tracks,
        _searchQuery,
        _selectedFolderPath,
    ) { tracks, query, folder ->
        LegacyLibraryFilter.filterTracks(tracks, query, folder)
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = emptyList(),
    )

    val displayedFolders: StateFlow<List<FolderSummary>> = combine(
        localMusicRepository.folders,
        _searchQuery,
    ) { folders, query ->
        LegacyLibraryFilter.filterFolders(folders, query)
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = emptyList(),
    )

    private var libraryWatchingStarted = false
    private var observerJob: Job? = null

    init {
        playbackController.connect()
        viewModelScope.launch {
            localMusicRepository.tracks.collect { tracks ->
                playbackController.syncTrackCatalog(tracks)
            }
        }
    }

    @OptIn(FlowPreview::class)
    fun onAudioPermissionGranted() {
        if (libraryWatchingStarted) return
        libraryWatchingStarted = true

        viewModelScope.launch { scanner.triggerScan() }
        observerJob = viewModelScope.launch {
            mediaStoreObserver.changes()
                .debounce(MEDIA_STORE_DEBOUNCE_MS)
                .catch { /* Ignore observer teardown errors cleanly. */ }
                .collect { scanner.triggerScan() }
        }
    }

    fun rescan() {
        viewModelScope.launch { scanner.triggerScan() }
    }

    fun selectTab(tab: LegacyTab) {
        _activeTab.value = tab
        if (tab == LegacyTab.SONGS) {
            _selectedFolderPath.value = null
        }
    }

    fun openFolder(path: String) {
        _activeTab.value = LegacyTab.FOLDERS
        _selectedFolderPath.value = path
    }

    fun closeFolder() {
        _selectedFolderPath.value = null
    }

    fun setSearchQuery(query: String) {
        _searchQuery.value = query
    }

    fun playTrackAt(index: Int) {
        val current = displayedTracks.value
        if (index in current.indices) {
            playbackController.playTracks(current, index)
        }
    }

    fun playCurrentListFromStart() {
        val current = displayedTracks.value
        if (current.isNotEmpty()) {
            playbackController.playTracks(current, 0)
        }
    }

    fun togglePlayPause() = playbackController.togglePlayPause()
    fun skipToNext() = playbackController.skipToNext()
    fun skipToPrevious() = playbackController.skipToPrevious()
    fun seekTo(positionMs: Long) = playbackController.seekTo(positionMs)
    fun toggleShuffle() = playbackController.toggleShuffle()
    fun cycleRepeatMode() = playbackController.cycleRepeatMode()
    fun clearPlaybackError() = playbackController.clearError()

    fun applyEqPreset(presetName: String, enabled: Boolean) {
        val preset = BuiltInEqPresets.firstOrNull { it.name == presetName } ?: BuiltInEqPresets.first()
        viewModelScope.launch {
            preferencesDataSource.updateEqualizer { current ->
                current.copy(
                    enabled = enabled,
                    activePresetName = preset.name,
                    bandGainsDb = preset.bandGainsDb,
                    preampDb = preset.preampDb,
                )
            }
        }
    }

    fun setReplayGainMode(mode: ReplayGainMode) {
        viewModelScope.launch {
            preferencesDataSource.updateEqualizer { current ->
                current.copy(replayGainMode = mode)
            }
        }
    }

    override fun onCleared() {
        observerJob?.cancel()
        super.onCleared()
    }

    private companion object {
        const val MEDIA_STORE_DEBOUNCE_MS = 1_500L
    }
}
