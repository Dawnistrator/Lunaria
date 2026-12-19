package com.lunaria.music.eclipse

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.core.app.ActivityCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.lunaria.core.mediascanner.permission.hasAudioReadPermission
import com.lunaria.core.mediascanner.permission.hasNotificationPermission
import com.lunaria.core.mediascanner.permission.isNotificationPermissionRequired
import com.lunaria.core.mediascanner.permission.requiredAudioPermissionForApi
import com.lunaria.core.model.AudioPermissionStatus
import com.lunaria.music.eclipse.theme.EclipseTheme
import com.lunaria.music.eclipse.theme.buildEclipseColorsFromSeed
import com.lunaria.music.eclipse.theme.extractEclipseColorsFromArtwork
import com.lunaria.music.eclipse.ui.EclipseShell
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@AndroidEntryPoint
class EclipseMainActivity : ComponentActivity() {

    private val viewModel: EclipseMainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isNavigationBarContrastEnforced = false
        }

        setContent {
            val context = LocalContext.current
            val activity = remember(context) { context.findActivity() }
            val audioPermissionName = remember { requiredAudioPermissionForApi() }

            var granted by remember { mutableStateOf(hasAudioReadPermission(context)) }
            var permanentlyDenied by rememberSaveable { mutableStateOf(false) }

            val audioPermissionLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.RequestPermission(),
            ) {
                granted = hasAudioReadPermission(context)
                if (!granted && activity != null &&
                    !ActivityCompat.shouldShowRequestPermissionRationale(activity, audioPermissionName)
                ) {
                    permanentlyDenied = true
                }
            }

            LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
                granted = hasAudioReadPermission(context)
                if (granted) permanentlyDenied = false
            }

            val permissionStatus = when {
                granted -> AudioPermissionStatus.Granted
                permanentlyDenied -> AudioPermissionStatus.PermanentlyDenied
                else -> AudioPermissionStatus.Denied
            }

            LaunchedEffect(permissionStatus) {
                if (permissionStatus == AudioPermissionStatus.Granted) {
                    viewModel.onAudioPermissionGranted()
                }
            }

            val tracks by viewModel.tracks.collectAsStateWithLifecycle()
            val albums by viewModel.albums.collectAsStateWithLifecycle()
            val artists by viewModel.artists.collectAsStateWithLifecycle()
            val folders by viewModel.folders.collectAsStateWithLifecycle()
            val scanState by viewModel.scanState.collectAsStateWithLifecycle()
            val playbackState by viewModel.playbackState.collectAsStateWithLifecycle()
            val equalizerSettings by viewModel.equalizerSettings.collectAsStateWithLifecycle()
            val audioCapabilities by viewModel.audioCapabilities.collectAsStateWithLifecycle()
            val deviceEqProfiles by viewModel.deviceEqProfiles.collectAsStateWithLifecycle()
            val lyricsState by viewModel.lyricsState.collectAsStateWithLifecycle()

            val notificationLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.RequestPermission(),
            ) { }
            LaunchedEffect(playbackState.isPlaying) {
                if (playbackState.isPlaying &&
                    isNotificationPermissionRequired() &&
                    !hasNotificationPermission(this@EclipseMainActivity)
                ) {
                    val alreadyAsked = withContext(Dispatchers.IO) {
                        val prefs = getSharedPreferences("lunaria_eclipse_perms", Context.MODE_PRIVATE)
                        val asked = prefs.getBoolean("asked_post_notifications", false)
                        if (!asked) {
                            prefs.edit().putBoolean("asked_post_notifications", true).apply()
                        }
                        asked
                    }
                    if (!alreadyAsked) {
                        notificationLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                    }
                }
            }

            val currentTrack = playbackState.currentTrack
            val artKey = currentTrack?.let { "${it.id}:${it.artworkUri.orEmpty()}" }
            val ambientColors by produceState(
                initialValue = remember { buildEclipseColorsFromSeed() },
                key1 = artKey,
            ) {
                value = extractEclipseColorsFromArtwork(context, currentTrack)
            }

            EclipseTheme(targetColors = ambientColors) {
                EclipseShell(
                    audioPermission = permissionStatus,
                    onPermissionAction = {
                        when (permissionStatus) {
                            AudioPermissionStatus.Granted -> Unit
                            AudioPermissionStatus.PermanentlyDenied -> context.openAppSettings()
                            AudioPermissionStatus.Denied -> audioPermissionLauncher.launch(audioPermissionName)
                        }
                    },
                    tracks = tracks,
                    albums = albums,
                    artists = artists,
                    folders = folders,
                    scanState = scanState,
                    playbackState = playbackState,
                    equalizerSettings = equalizerSettings,
                    audioCapabilities = audioCapabilities,
                    deviceEqProfiles = deviceEqProfiles,
                    lyricsState = lyricsState,
                    onRescan = viewModel::rescan,
                    onPlayTracks = viewModel::playTracks,
                    onTogglePlayPause = viewModel::togglePlayPause,
                    onNext = viewModel::skipToNext,
                    onPrevious = viewModel::skipToPrevious,
                    onSeek = viewModel::seekTo,
                    onToggleShuffle = viewModel::toggleShuffle,
                    onCycleRepeat = viewModel::cycleRepeatMode,
                    onToggleFavorite = viewModel::toggleFavorite,
                    onSkipToQueueIndex = viewModel::skipToQueueIndex,
                    onRemoveQueueItem = viewModel::removeQueueItem,
                    onDismissError = viewModel::clearPlaybackError,
                    onSetEqEnabled = viewModel::setEqEnabled,
                    onApplyEqPreset = viewModel::applyEqPreset,
                    onPreviewBandGain = viewModel::previewEqBandGain,
                    onSetBandGain = viewModel::setEqBandGain,
                    onSetPreamp = viewModel::setEqPreamp,
                    onSetReplayGainMode = viewModel::setReplayGainMode,
                    onResetEq = viewModel::resetEq,
                    onSaveProfileForActiveDevice = viewModel::saveEqProfileForActiveDevice,
                    onApplyDeviceProfile = viewModel::applyDeviceEqProfile,
                    onRemoveDeviceProfile = viewModel::removeDeviceEqProfile,
                    onOpenBluetoothSettings = { context.openBluetoothSettings() },
                    onOpenDeveloperOptions = { context.openDeveloperOptions() },
                )
            }
        }
    }
}

private fun Context.openAppSettings() {
    val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
        data = Uri.fromParts("package", packageName, null)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    startActivity(intent)
}

private fun Context.openBluetoothSettings() {
    val intent = Intent(Settings.ACTION_BLUETOOTH_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    runCatching { startActivity(intent) }
}

private fun Context.openDeveloperOptions() {
    val devIntent = Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    if (runCatching { startActivity(devIntent) }.isFailure) {
        openBluetoothSettings()
    }
}

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}
