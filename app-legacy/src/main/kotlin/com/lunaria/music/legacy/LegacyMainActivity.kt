package com.lunaria.music.legacy

import android.Manifest
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.text.Editable
import android.text.TextWatcher
import android.view.View
import android.view.inputmethod.InputMethodManager
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.SeekBar
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.recyclerview.widget.LinearLayoutManager
import com.lunaria.core.mediascanner.permission.hasAudioReadPermission
import com.lunaria.core.mediascanner.permission.hasNotificationPermission
import com.lunaria.core.mediascanner.permission.isNotificationPermissionRequired
import com.lunaria.core.mediascanner.permission.requiredAudioPermissionForApi
import com.lunaria.core.mediascanner.scanner.ScanStatus
import com.lunaria.core.model.AudioPermissionStatus
import com.lunaria.core.model.BuiltInEqPresets
import com.lunaria.core.model.EqualizerSettings
import com.lunaria.core.model.FolderSummary
import com.lunaria.core.model.PlaybackState
import com.lunaria.core.model.RepeatMode
import com.lunaria.core.model.ReplayGainMode
import com.lunaria.core.model.Track
import com.lunaria.music.legacy.artwork.LegacyArtworkLoader
import com.lunaria.music.legacy.data.LegacyLibraryFilter
import com.lunaria.music.legacy.data.LegacyTab
import com.lunaria.music.legacy.databinding.ActivityLegacyMainBinding
import com.lunaria.music.legacy.ui.LegacyFolderAdapter
import com.lunaria.music.legacy.ui.LegacyTrackAdapter
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@AndroidEntryPoint
class LegacyMainActivity : ComponentActivity() {

    private val viewModel: LegacyMainViewModel by viewModels()
    private lateinit var binding: ActivityLegacyMainBinding
    private lateinit var artworkLoader: LegacyArtworkLoader
    private lateinit var trackAdapter: LegacyTrackAdapter
    private lateinit var folderAdapter: LegacyFolderAdapter

    private val audioPermission by lazy { requiredAudioPermissionForApi() }
    private var permissionStatus = AudioPermissionStatus.Denied
    private var permanentlyDenied = false
    private var isSearchOpen = false
    private var isNowPlayingOpen = false
    private var isUserSeeking = false
    private var lastMiniArtworkKey: String? = null
    private var lastNpArtworkKey: String? = null

    private val audioPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) {
        refreshPermissionStatus(afterRequest = true)
    }

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityLegacyMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        artworkLoader = LegacyArtworkLoader(applicationContext, lifecycleScope)

        val rowThumbPx = dpToPx(44)
        val rowPadPx = dpToPx(10)
        trackAdapter = LegacyTrackAdapter(
            artworkLoader = artworkLoader,
            rowThumbPx = rowThumbPx,
            placeholderPaddingPx = rowPadPx,
            onTrackClick = viewModel::playTrackAt,
        )
        folderAdapter = LegacyFolderAdapter { folder ->
            viewModel.openFolder(folder.path)
        }

        setupViews()
        setupBackNavigation()
        observeViewModel()
        refreshPermissionStatus(afterRequest = false)
    }

    override fun onResume() {
        super.onResume()
        refreshPermissionStatus(afterRequest = false)
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= TRIM_MEMORY_BACKGROUND) {
            artworkLoader.clearMemoryCache()
        }
    }

    override fun onLowMemory() {
        super.onLowMemory()
        artworkLoader.clearMemoryCache()
    }

    private fun setupViews() {
        binding.listRecycler.apply {
            layoutManager = LinearLayoutManager(this@LegacyMainActivity)
            setHasFixedSize(true)
            itemAnimator = null
        }

        binding.btnBackFolder.setOnClickListener { viewModel.closeFolder() }
        binding.btnSearch.setOnClickListener { toggleSearchBar() }
        binding.btnRescan.setOnClickListener {
            if (permissionStatus == AudioPermissionStatus.Granted) {
                viewModel.rescan()
            } else {
                handlePermissionCta()
            }
        }
        binding.btnEq.setOnClickListener { showEqualizerDialog() }
        binding.btnNpEq.setOnClickListener { showEqualizerDialog() }

        binding.btnClearSearch.setOnClickListener {
            if (binding.etSearch.text.isNotEmpty()) {
                binding.etSearch.setText("")
            } else {
                closeSearchBar()
            }
        }

        binding.etSearch.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = Unit
            override fun afterTextChanged(s: Editable?) {
                viewModel.setSearchQuery(s?.toString().orEmpty())
            }
        })

        binding.tabSongs.setOnClickListener { viewModel.selectTab(LegacyTab.SONGS) }
        binding.tabFolders.setOnClickListener { viewModel.selectTab(LegacyTab.FOLDERS) }
        binding.btnPlayFolder.setOnClickListener { viewModel.playCurrentListFromStart() }

        binding.miniPlayerRow.setOnClickListener { setNowPlayingVisible(true) }
        binding.btnMiniPrev.setOnClickListener { viewModel.skipToPrevious() }
        binding.btnMiniPlayPause.setOnClickListener { viewModel.togglePlayPause() }
        binding.btnMiniNext.setOnClickListener { viewModel.skipToNext() }

        binding.btnNpCollapse.setOnClickListener { setNowPlayingVisible(false) }
        binding.btnNpDismissError.setOnClickListener { viewModel.clearPlaybackError() }
        binding.btnNpShuffle.setOnClickListener { viewModel.toggleShuffle() }
        binding.btnNpPrev.setOnClickListener { viewModel.skipToPrevious() }
        binding.btnNpPlayPause.setOnClickListener { viewModel.togglePlayPause() }
        binding.btnNpNext.setOnClickListener { viewModel.skipToNext() }
        binding.btnNpRepeat.setOnClickListener { viewModel.cycleRepeatMode() }

        binding.seekbarNp.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                if (fromUser) {
                    val duration = viewModel.playbackState.value.durationMs
                    val previewMs = (duration * progress) / SEEK_MAX
                    binding.tvNpElapsed.text = LegacyLibraryFilter.formatDurationMs(previewMs)
                }
            }

            override fun onStartTrackingTouch(seekBar: SeekBar?) {
                isUserSeeking = true
            }

            override fun onStopTrackingTouch(seekBar: SeekBar?) {
                val duration = viewModel.playbackState.value.durationMs
                val targetMs = ((duration * (seekBar?.progress ?: 0)) / SEEK_MAX).coerceAtLeast(0L)
                isUserSeeking = false
                viewModel.seekTo(targetMs)
            }
        })
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    when {
                        isNowPlayingOpen -> setNowPlayingVisible(false)
                        isSearchOpen -> closeSearchBar()
                        viewModel.selectedFolderPath.value != null -> viewModel.closeFolder()
                        else -> {
                            isEnabled = false
                            onBackPressedDispatcher.onBackPressed()
                        }
                    }
                }
            },
        )
    }

    private fun observeViewModel() {
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                launch {
                    combine(
                        viewModel.activeTab,
                        viewModel.selectedFolderPath,
                        viewModel.displayedTracks,
                        viewModel.displayedFolders,
                        viewModel.searchQuery,
                    ) { tab, folderPath, tracks, folders, query ->
                        BrowserUiSnapshot(tab, folderPath, tracks, folders, query)
                    }.collect { snapshot ->
                        renderBrowserUi(snapshot)
                    }
                }

                launch {
                    viewModel.scanState.collect { status ->
                        renderScanStatus(status)
                    }
                }

                launch {
                    viewModel.playbackState.collect { state ->
                        renderPlaybackState(state)
                    }
                }

                launch {
                    viewModel.equalizerSettings.collect { eq ->
                        renderEqIndicator(eq)
                    }
                }
            }
        }
    }

    private fun renderBrowserUi(snapshot: BrowserUiSnapshot) {
        val showingTracks = snapshot.tab == LegacyTab.SONGS || snapshot.selectedFolderPath != null

        binding.btnBackFolder.visibility =
            if (snapshot.selectedFolderPath != null) View.VISIBLE else View.GONE
        binding.tabBar.visibility =
            if (snapshot.selectedFolderPath == null) View.VISIBLE else View.GONE

        if (snapshot.selectedFolderPath != null) {
            val folderName = snapshot.selectedFolderPath.substringAfterLast('/').ifBlank {
                snapshot.selectedFolderPath
            }
            binding.tvToolbarTitle.text = folderName
            binding.tvToolbarSubtitle.text = snapshot.selectedFolderPath
            binding.tvToolbarSubtitle.visibility = View.VISIBLE
            binding.folderActionBar.visibility = View.VISIBLE
            binding.tvFolderTrackCount.text =
                if (snapshot.tracks.size == 1) "1 track" else "${snapshot.tracks.size} tracks"
        } else {
            binding.tvToolbarTitle.setText(R.string.app_name)
            binding.tvToolbarSubtitle.visibility = View.GONE
            binding.folderActionBar.visibility = View.GONE
        }

        val activeBg = R.drawable.bg_pill_active
        val inactiveBg = R.drawable.bg_pill_inactive
        val activeText = ContextCompat.getColor(this, R.color.lunaria_on_accent)
        val inactiveText = ContextCompat.getColor(this, R.color.lunaria_text_secondary)

        if (snapshot.tab == LegacyTab.SONGS) {
            binding.tabSongs.setBackgroundResource(activeBg)
            binding.tabSongs.setTextColor(activeText)
            binding.tabFolders.setBackgroundResource(inactiveBg)
            binding.tabFolders.setTextColor(inactiveText)
        } else {
            binding.tabSongs.setBackgroundResource(inactiveBg)
            binding.tabSongs.setTextColor(inactiveText)
            binding.tabFolders.setBackgroundResource(activeBg)
            binding.tabFolders.setTextColor(activeText)
        }

        if (showingTracks) {
            if (binding.listRecycler.adapter !== trackAdapter) {
                binding.listRecycler.adapter = trackAdapter
            }
            trackAdapter.submitList(snapshot.tracks)
        } else {
            if (binding.listRecycler.adapter !== folderAdapter) {
                binding.listRecycler.adapter = folderAdapter
            }
            folderAdapter.submitList(snapshot.folders)
        }

        val itemCount = if (showingTracks) snapshot.tracks.size else snapshot.folders.size
        updateStateCard(itemCount = itemCount, query = snapshot.query)
    }

    private fun updateStateCard(itemCount: Int, query: String) {
        if (permissionStatus != AudioPermissionStatus.Granted) {
            binding.listRecycler.visibility = View.GONE
            binding.stateCard.visibility = View.VISIBLE
            if (permissionStatus == AudioPermissionStatus.PermanentlyDenied) {
                binding.tvStateTitle.setText(R.string.permission_settings_title)
                binding.tvStateBody.setText(R.string.permission_settings_body)
                binding.btnStateAction.setText(R.string.permission_settings_cta)
            } else {
                binding.tvStateTitle.setText(R.string.permission_title)
                binding.tvStateBody.setText(R.string.permission_body)
                binding.btnStateAction.setText(R.string.permission_grant_cta)
            }
            binding.btnStateAction.setOnClickListener { handlePermissionCta() }
            return
        }

        if (itemCount == 0 && viewModel.scanState.value !is ScanStatus.Scanning) {
            binding.listRecycler.visibility = View.GONE
            binding.stateCard.visibility = View.VISIBLE
            if (query.isNotBlank()) {
                binding.tvStateTitle.setText(R.string.empty_search_title)
                binding.tvStateBody.setText(R.string.empty_search_body)
                binding.btnStateAction.setText(R.string.clear_search_cta)
                binding.btnStateAction.setOnClickListener {
                    binding.etSearch.setText("")
                }
            } else {
                binding.tvStateTitle.setText(R.string.empty_library_title)
                binding.tvStateBody.setText(R.string.empty_library_body)
                binding.btnStateAction.setText(R.string.rescan_cta)
                binding.btnStateAction.setOnClickListener { viewModel.rescan() }
            }
            return
        }

        binding.stateCard.visibility = View.GONE
        binding.listRecycler.visibility = View.VISIBLE
    }

    private fun renderScanStatus(status: ScanStatus) {
        when (status) {
            is ScanStatus.Scanning -> {
                binding.scanStatusBar.visibility = View.VISIBLE
                if (status.totalCount > 0) {
                    binding.progressScan.isIndeterminate = false
                    binding.progressScan.max = status.totalCount
                    binding.progressScan.progress = status.indexedCount.coerceIn(0, status.totalCount)
                    binding.tvScanStatus.text = getString(
                        R.string.scanning_progress,
                        status.indexedCount,
                        status.totalCount,
                    )
                } else {
                    binding.progressScan.isIndeterminate = true
                    binding.tvScanStatus.setText(R.string.scanning_starting)
                }
            }

            is ScanStatus.Error -> {
                binding.scanStatusBar.visibility = View.VISIBLE
                binding.progressScan.isIndeterminate = false
                binding.progressScan.progress = 0
                binding.tvScanStatus.text = status.message
            }

            else -> {
                binding.scanStatusBar.visibility = View.GONE
            }
        }
    }

    private fun renderPlaybackState(state: PlaybackState) {
        val track = state.currentTrack
        trackAdapter.setActiveTrackId(track?.id)

        if (track == null) {
            binding.miniPlayerDock.visibility = View.GONE
            if (isNowPlayingOpen) {
                setNowPlayingVisible(false)
            }
            return
        }

        if (state.isPlaying) {
            maybeRequestNotificationPermission()
        }

        binding.miniPlayerDock.visibility = View.VISIBLE
        binding.tvMiniTitle.text = track.title
        binding.tvMiniSubtitle.text = track.artist
        binding.btnMiniPlayPause.setImageResource(
            if (state.isPlaying) R.drawable.ic_pause else R.drawable.ic_play_arrow,
        )
        val miniProgressValue = (state.progress * SEEK_MAX).toInt().coerceIn(0, SEEK_MAX)
        binding.miniProgress.progress = miniProgressValue

        val miniArtKey = "${track.id}:${track.artworkUri.orEmpty()}"
        if (lastMiniArtworkKey != miniArtKey) {
            lastMiniArtworkKey = miniArtKey
            artworkLoader.loadInto(
                imageView = binding.ivMiniArtwork,
                artworkUri = track.artworkUri,
                targetPx = dpToPx(44),
                placeholderPaddingPx = dpToPx(10),
                fallbackTrackUri = track.contentUri,
            )
        }

        binding.tvNpTitle.text = track.title
        binding.tvNpArtistAlbum.text = "${track.artist} • ${track.album}"
        binding.tvNpAudioSpec.text = LegacyLibraryFilter.formatDetailedAudioSpec(track.audioSpec)
        binding.tvNpQueuePos.text = if (state.queue.isNotEmpty() && state.currentIndex >= 0) {
            "${state.currentIndex + 1} / ${state.queue.size}"
        } else {
            ""
        }

        binding.btnNpPlayPause.setImageResource(
            if (state.isPlaying) R.drawable.ic_pause else R.drawable.ic_play_arrow,
        )

        val npArtKey = "${track.id}:${track.artworkUri.orEmpty()}"
        if (lastNpArtworkKey != npArtKey) {
            lastNpArtworkKey = npArtKey
            artworkLoader.loadInto(
                imageView = binding.ivNpArtwork,
                artworkUri = track.artworkUri,
                targetPx = dpToPx(256),
                placeholderPaddingPx = dpToPx(72),
                fallbackTrackUri = track.contentUri,
            )
        }

        binding.tvNpDuration.text = LegacyLibraryFilter.formatDurationMs(state.durationMs)
        if (!isUserSeeking) {
            binding.tvNpElapsed.text = LegacyLibraryFilter.formatDurationMs(state.positionMs)
            binding.seekbarNp.progress = miniProgressValue
        }

        val accentTint = ColorStateList.valueOf(ContextCompat.getColor(this, R.color.lunaria_accent))
        val mutedTint = ColorStateList.valueOf(ContextCompat.getColor(this, R.color.lunaria_text_muted))

        binding.btnNpShuffle.imageTintList = if (state.shuffleEnabled) accentTint else mutedTint
        binding.btnNpRepeat.setImageResource(
            if (state.repeatMode == RepeatMode.ONE) R.drawable.ic_repeat_one else R.drawable.ic_repeat,
        )
        binding.btnNpRepeat.imageTintList =
            if (state.repeatMode == RepeatMode.OFF) mutedTint else accentTint

        val errorMsg = state.errorMessage
        if (errorMsg.isNullOrBlank()) {
            binding.npErrorBanner.visibility = View.GONE
        } else {
            binding.tvNpError.text = errorMsg
            binding.npErrorBanner.visibility = View.VISIBLE
        }
    }

    private fun renderEqIndicator(eq: EqualizerSettings) {
        val active = eq.enabled || eq.replayGainMode != ReplayGainMode.OFF
        val colorRes = if (active) R.color.lunaria_accent else R.color.lunaria_text_secondary
        val tint = ColorStateList.valueOf(ContextCompat.getColor(this, colorRes))
        binding.btnEq.imageTintList = tint
        binding.btnNpEq.imageTintList = tint
    }

    private fun showEqualizerDialog() {
        val eq = viewModel.equalizerSettings.value
        val pad = dpToPx(20)
        // Platform Material radio buttons are 32 dp tall; keep each option at least a 48 dp target.
        val minTouchTarget = dpToPx(48)
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, dpToPx(12), pad, dpToPx(4))
        }

        val presetHeader = TextView(this).apply {
            setText(R.string.eq_preset_label)
            setTextColor(ContextCompat.getColor(context, R.color.lunaria_accent))
            textSize = 13f
        }
        ViewCompat.setAccessibilityHeading(presetHeader, true)
        container.addView(presetHeader)

        val presetGroup = RadioGroup(this).apply {
            orientation = RadioGroup.VERTICAL
            setPadding(0, dpToPx(4), 0, dpToPx(12))
        }

        val offBtn = RadioButton(this).apply {
            id = View.generateViewId()
            setText(R.string.eq_off)
            setTextColor(ContextCompat.getColor(context, R.color.lunaria_text_primary))
            minHeight = minTouchTarget
            isChecked = !eq.enabled
            setOnClickListener { viewModel.applyEqPreset("Flat", enabled = false) }
        }
        presetGroup.addView(offBtn)

        BuiltInEqPresets.forEach { preset ->
            val rb = RadioButton(this).apply {
                id = View.generateViewId()
                text = preset.name
                setTextColor(ContextCompat.getColor(context, R.color.lunaria_text_primary))
                minHeight = minTouchTarget
                isChecked = eq.enabled && eq.activePresetName == preset.name
                setOnClickListener { viewModel.applyEqPreset(preset.name, enabled = true) }
            }
            presetGroup.addView(rb)
        }
        container.addView(presetGroup)

        val rgHeader = TextView(this).apply {
            setText(R.string.replaygain_label)
            setTextColor(ContextCompat.getColor(context, R.color.lunaria_accent))
            textSize = 13f
        }
        ViewCompat.setAccessibilityHeading(rgHeader, true)
        container.addView(rgHeader)

        val rgGroup = RadioGroup(this).apply {
            orientation = RadioGroup.VERTICAL
            setPadding(0, dpToPx(4), 0, 0)
        }

        val rgModes = listOf(
            ReplayGainMode.OFF to R.string.replaygain_off,
            ReplayGainMode.TRACK to R.string.replaygain_track,
            ReplayGainMode.ALBUM to R.string.replaygain_album,
        )
        rgModes.forEach { (mode, labelRes) ->
            val rb = RadioButton(this).apply {
                id = View.generateViewId()
                setText(labelRes)
                setTextColor(ContextCompat.getColor(context, R.color.lunaria_text_primary))
                minHeight = minTouchTarget
                isChecked = eq.replayGainMode == mode
                setOnClickListener { viewModel.setReplayGainMode(mode) }
            }
            rgGroup.addView(rb)
        }
        container.addView(rgGroup)

        AlertDialog.Builder(this, R.style.Theme_LunariaClassic_Dialog)
            .setTitle(R.string.eq_dialog_title)
            .setView(container)
            .setPositiveButton(R.string.close_label, null)
            .show()
    }

    private fun toggleSearchBar() {
        if (isSearchOpen) closeSearchBar() else openSearchBar()
    }

    private fun openSearchBar() {
        isSearchOpen = true
        binding.searchBarContainer.visibility = View.VISIBLE
        binding.etSearch.requestFocus()
        val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
        imm?.showSoftInput(binding.etSearch, 0)
    }

    private fun closeSearchBar() {
        isSearchOpen = false
        binding.etSearch.setText("")
        binding.searchBarContainer.visibility = View.GONE
        val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
        imm?.hideSoftInputFromWindow(binding.etSearch.windowToken, 0)
    }

    private fun setNowPlayingVisible(visible: Boolean) {
        isNowPlayingOpen = visible
        binding.nowPlayingOverlay.visibility = if (visible) View.VISIBLE else View.GONE
    }

    private fun refreshPermissionStatus(afterRequest: Boolean) {
        val granted = hasAudioReadPermission(this)
        if (granted) {
            permanentlyDenied = false
            permissionStatus = AudioPermissionStatus.Granted
            viewModel.onAudioPermissionGranted()
        } else {
            if (afterRequest &&
                !ActivityCompat.shouldShowRequestPermissionRationale(this, audioPermission)
            ) {
                permanentlyDenied = true
            }
            permissionStatus = if (permanentlyDenied) {
                AudioPermissionStatus.PermanentlyDenied
            } else {
                AudioPermissionStatus.Denied
            }
        }
        val activeSnapshot = BrowserUiSnapshot(
            tab = viewModel.activeTab.value,
            selectedFolderPath = viewModel.selectedFolderPath.value,
            tracks = viewModel.displayedTracks.value,
            folders = viewModel.displayedFolders.value,
            query = viewModel.searchQuery.value,
        )
        val count = if (activeSnapshot.tab == LegacyTab.SONGS || activeSnapshot.selectedFolderPath != null) {
            activeSnapshot.tracks.size
        } else {
            activeSnapshot.folders.size
        }
        updateStateCard(count, activeSnapshot.query)
    }

    private fun handlePermissionCta() {
        when (permissionStatus) {
            AudioPermissionStatus.Granted -> Unit
            AudioPermissionStatus.PermanentlyDenied -> openAppSettings()
            AudioPermissionStatus.Denied -> audioPermissionLauncher.launch(audioPermission)
        }
    }

    private fun openAppSettings() {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivity(intent)
    }

    private fun maybeRequestNotificationPermission() {
        if (!isNotificationPermissionRequired() || hasNotificationPermission(this)) return
        lifecycleScope.launch {
            val alreadyAsked = withContext(Dispatchers.IO) {
                val prefs = getSharedPreferences("lunaria_legacy_perms", Context.MODE_PRIVATE)
                val asked = prefs.getBoolean("asked_post_notifications", false)
                if (!asked) {
                    prefs.edit().putBoolean("asked_post_notifications", true).apply()
                }
                asked
            }
            if (!alreadyAsked) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    private fun dpToPx(dp: Int): Int = (dp * resources.displayMetrics.density).toInt().coerceAtLeast(1)

    private data class BrowserUiSnapshot(
        val tab: LegacyTab,
        val selectedFolderPath: String?,
        val tracks: List<Track>,
        val folders: List<FolderSummary>,
        val query: String,
    )

    private companion object {
        const val SEEK_MAX = 1_000
    }
}
