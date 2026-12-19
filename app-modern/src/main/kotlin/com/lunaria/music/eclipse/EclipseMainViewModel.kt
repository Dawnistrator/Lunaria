package com.lunaria.music.eclipse

import android.os.Build
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.lunaria.core.audioengine.LunariaDspConfigStore
import com.lunaria.core.audioengine.LunariaPlaybackController
import com.lunaria.core.audioengine.UsbBitPerfectManager
import com.lunaria.core.database.preferences.LunariaPreferencesDataSource
import com.lunaria.core.database.repository.LocalMusicRepository
import com.lunaria.core.mediascanner.lyrics.LocalLyricsLoader
import com.lunaria.core.mediascanner.scanner.AudioLibraryScanner
import com.lunaria.core.mediascanner.scanner.MediaStoreObserver
import com.lunaria.core.mediascanner.scanner.ScanStatus
import com.lunaria.core.model.AlbumSummary
import com.lunaria.core.model.ArtistSummary
import com.lunaria.core.model.AudioCapabilitiesSnapshot
import com.lunaria.core.model.DeviceEqProfile
import com.lunaria.core.model.EqualizerPreset
import com.lunaria.core.model.EqualizerSettings
import com.lunaria.core.model.FolderSummary
import com.lunaria.core.model.PlaybackState
import com.lunaria.core.model.ReplayGainMode
import com.lunaria.core.model.StandardEqFrequenciesHz
import com.lunaria.core.model.Track
import com.lunaria.music.eclipse.data.EclipseLyricsUiState
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

@HiltViewModel
class EclipseMainViewModel @Inject constructor(
    private val localMusicRepository: LocalMusicRepository,
    private val scanner: AudioLibraryScanner,
    private val mediaStoreObserver: MediaStoreObserver,
    private val playbackController: LunariaPlaybackController,
    private val preferencesDataSource: LunariaPreferencesDataSource,
    private val lyricsLoader: LocalLyricsLoader,
    private val dspConfigStore: LunariaDspConfigStore,
    usbBitPerfectManager: UsbBitPerfectManager,
) : ViewModel() {

    val tracks: StateFlow<List<Track>> = localMusicRepository.tracks.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = emptyList(),
    )

    val albums: StateFlow<List<AlbumSummary>> = localMusicRepository.albums.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = emptyList(),
    )

    val artists: StateFlow<List<ArtistSummary>> = localMusicRepository.artists.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = emptyList(),
    )

    val folders: StateFlow<List<FolderSummary>> = localMusicRepository.folders.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = emptyList(),
    )

    val scanState: StateFlow<ScanStatus> = scanner.scanState

    val playbackState: StateFlow<PlaybackState> = playbackController.playbackState

    val equalizerSettings: StateFlow<EqualizerSettings> = preferencesDataSource.preferences
        .map { it.equalizer }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000),
            initialValue = EqualizerSettings(),
        )

    val audioCapabilities: StateFlow<AudioCapabilitiesSnapshot> = usbBitPerfectManager.routeSnapshot
        .map { it.capabilities }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000),
            initialValue = AudioCapabilitiesSnapshot(
                apiLevel = Build.VERSION.SDK_INT,
                supportsFloatOutput = true,
                supportsDirectPlayback = false,
                supportsBitPerfectUsb = false,
                activeOutputSummary = "Detecting audio output…",
            ),
        )

    val deviceEqProfiles: StateFlow<Map<String, DeviceEqProfile>> = preferencesDataSource.preferences
        .map { it.deviceEqProfiles }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000),
            initialValue = emptyMap(),
        )

    private val _lyricsState = MutableStateFlow(EclipseLyricsUiState())
    val lyricsState: StateFlow<EclipseLyricsUiState> = _lyricsState.asStateFlow()

    private var libraryWatchingStarted = false
    private var observerJob: Job? = null
    private var lyricsJob: Job? = null

    init {
        playbackController.connect()
        viewModelScope.launch {
            localMusicRepository.tracks.collect { catalog ->
                playbackController.syncTrackCatalog(catalog)
            }
        }
        viewModelScope.launch {
            playbackState
                .map { it.currentTrack?.id }
                .distinctUntilChanged()
                .collect { trackId ->
                    lyricsJob?.cancel()
                    val activeTrack = playbackState.value.currentTrack
                    if (trackId == null || activeTrack == null) {
                        _lyricsState.value = EclipseLyricsUiState()
                    } else {
                        _lyricsState.value = EclipseLyricsUiState(trackId = trackId, isLoading = true)
                        lyricsJob = viewModelScope.launch {
                            val parsed = lyricsLoader.loadLyrics(activeTrack)
                            _lyricsState.value = EclipseLyricsUiState(
                                trackId = trackId,
                                isLoading = false,
                                lyrics = parsed,
                            )
                        }
                    }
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
                .catch { /* Ignore observer teardown cleanly. */ }
                .collect { scanner.triggerScan() }
        }
    }

    fun rescan() {
        viewModelScope.launch { scanner.triggerScan() }
    }

    fun playTracks(tracks: List<Track>, startIndex: Int = 0) {
        playbackController.playTracks(tracks, startIndex)
    }

    fun togglePlayPause() = playbackController.togglePlayPause()
    fun skipToNext() = playbackController.skipToNext()
    fun skipToPrevious() = playbackController.skipToPrevious()
    fun seekTo(positionMs: Long) = playbackController.seekTo(positionMs)
    fun toggleShuffle() = playbackController.toggleShuffle()
    fun cycleRepeatMode() = playbackController.cycleRepeatMode()
    fun skipToQueueIndex(index: Int) = playbackController.skipToQueueIndex(index)
    fun removeQueueItem(index: Int) = playbackController.removeQueueItem(index)
    fun clearPlaybackError() = playbackController.clearError()

    fun toggleFavorite(track: Track) {
        viewModelScope.launch {
            localMusicRepository.toggleFavorite(track.id, !track.isFavorite)
        }
    }

    fun setEqEnabled(enabled: Boolean) {
        viewModelScope.launch {
            preferencesDataSource.updateEqualizer { it.copy(enabled = enabled) }
        }
    }

    fun applyEqPreset(preset: EqualizerPreset) {
        viewModelScope.launch {
            preferencesDataSource.updateEqualizer { current ->
                current.copy(
                    enabled = true,
                    activePresetName = preset.name,
                    bandGainsDb = preset.bandGainsDb,
                    preampDb = preset.preampDb,
                )
            }
        }
    }

    /**
     * Live fader feedback: updates the running DSP only. The playback service reads the same
     * in-process store, so the change is audible on the next audio buffer without a DataStore write.
     */
    fun previewEqBandGain(index: Int, gainDb: Float) {
        if (index !in StandardEqFrequenciesHz.indices) return
        dspConfigStore.updateEqualizerSettings(bandGainTransform(index, gainDb))
    }

    /** Persists a band gain once the fader is released, tapped, or adjusted by TalkBack. */
    fun setEqBandGain(index: Int, gainDb: Float) {
        if (index !in StandardEqFrequenciesHz.indices) return
        val transform = bandGainTransform(index, gainDb)
        dspConfigStore.updateEqualizerSettings(transform)
        viewModelScope.launch {
            preferencesDataSource.updateEqualizer(transform)
        }
    }

    private fun bandGainTransform(index: Int, gainDb: Float): (EqualizerSettings) -> EqualizerSettings =
        { current ->
            val updated = current.normalizedBandGains().toMutableList()
            updated[index] = gainDb.coerceIn(EqualizerSettings.MIN_GAIN_DB, EqualizerSettings.MAX_GAIN_DB)
            current.copy(
                enabled = true,
                activePresetName = "Custom",
                bandGainsDb = updated,
            )
        }

    fun setEqPreamp(preampDb: Float) {
        viewModelScope.launch {
            preferencesDataSource.updateEqualizer { current ->
                current.copy(
                    preampDb = preampDb.coerceIn(
                        EqualizerSettings.MIN_GAIN_DB,
                        EqualizerSettings.MAX_GAIN_DB,
                    ),
                )
            }
        }
    }

    fun setReplayGainMode(mode: ReplayGainMode) {
        viewModelScope.launch {
            preferencesDataSource.updateEqualizer { it.copy(replayGainMode = mode) }
        }
    }

    fun resetEq() {
        viewModelScope.launch {
            preferencesDataSource.updateEqualizer { current ->
                current.copy(
                    enabled = false,
                    activePresetName = "Flat",
                    bandGainsDb = List(10) { 0f },
                    preampDb = 0f,
                )
            }
        }
    }

    fun saveEqProfileForActiveDevice() {
        val label = audioCapabilities.value.activeOutputSummary
        // Before the output is known the label is a placeholder; a profile saved under it never recalls.
        if (!DeviceEqProfile.isAssignableDeviceKey(DeviceEqProfile.normalizeDeviceKey(label))) return
        val currentEq = equalizerSettings.value
        viewModelScope.launch {
            preferencesDataSource.saveDeviceEqProfile(label, currentEq)
        }
    }

    fun applyDeviceEqProfile(profile: DeviceEqProfile) {
        viewModelScope.launch {
            preferencesDataSource.updateEqualizer(profile::applyTo)
        }
    }

    fun removeDeviceEqProfile(deviceKey: String) {
        viewModelScope.launch {
            preferencesDataSource.removeDeviceEqProfile(deviceKey)
        }
    }

    override fun onCleared() {
        observerJob?.cancel()
        lyricsJob?.cancel()
        super.onCleared()
    }

    private companion object {
        const val MEDIA_STORE_DEBOUNCE_MS = 1_500L
    }
}
