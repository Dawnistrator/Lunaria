use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use lunaria_audio::{
    PlaybackEngine, PlaybackRequest, PlaybackStatus, PlaybackTelemetry, enumerate_render_devices,
};
use lunaria_db::{AppStoragePaths, LibraryDb, default_music_folder, resolve_storage_paths};
use lunaria_dsp::{BiquadDspEngine, DspConfigSnapshot, DspConfigStore};
use lunaria_model::{
    AlbumSummary, ArtistSummary, AudioDeviceInfo, AudioOutputMode, AudioSignalPath, AudioSpec,
    BUILT_IN_EQ_PRESETS, EqualizerSettings, FolderFilterConfig, FolderSummary, PersistedQueueState,
    RepeatMode, SearchCriteria, SearchFilterChip, SmartPlaylistType, Track, TrackId,
    TrackSortOrder, UserPreferences, clamp_playback_speed, parse_autoeq, tracks_for_smart_playlist,
};
use lunaria_scanner::{
    ScanConfig, is_supported_audio_file, load_local_lyrics, scan_library, scan_single_audio_file,
};
use lunaria_tags::{CoverArtEdit, TagEditRequest, save_track_tags};
use lunaria_win::{
    DiscordActivitySnapshot, DiscordRpcHost, DiscordRpcStatus, ECLIPSE_DISCORD_RPC_DEFAULTS,
    validate_discord_client_id, validate_discord_image_url,
};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::artwork_lookup::PublicCoverLookup;
use crate::backdrop::{EclipsePalette, extract_eclipse_palette};
use crate::stream_overlay::{
    NextSong, NowPlaying, OVERLAY_DESIGNS, OVERLAY_PORT, OverlayLook, OverlayOptions, PanelSource,
    StreamOverlay, overlay_accent, overlay_panel,
};

const ECLIPSE_UI_PREFS_FILE: &str = "eclipse_ui.json";
/// The first color offered when the user picks their own overlay panel color.
const DEFAULT_OVERLAY_PANEL_HEX: &str = "#2a2340";
/// Prior built-in GIF preset retained only to ignore it without rewriting saved preferences.
const LEGACY_ECLIPSE_RIM_GIF_URL: &str = "https://raw.githubusercontent.com/Dawnistrator/lunaria-eclipse-assets/main/lunaria_eclipse_rim_transparent.gif";
const COVER_LOOKUP_OFF_LABEL: &str = "Album cover: lookup is off";
const DISCORD_ACTIVITY_REASSERT_INTERVAL: Duration = Duration::from_secs(30);
const DISCORD_ACTIVITY_SEEK_THRESHOLD_MS: u64 = 2_000;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EqPresetDto {
    pub name: String,
    pub band_gains_db: Vec<f32>,
    pub preamp_db: f32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DeviceEqProfile {
    pub device_key: String,
    pub device_name: String,
    pub equalizer: EqualizerSettings,
}

#[derive(Debug, Clone, Serialize)]
pub struct TrackDto {
    pub id: String,
    pub file_path: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub album_artist: String,
    pub album_id: String,
    pub duration_ms: u64,
    pub track_number: u32,
    pub disc_number: u32,
    pub year: u32,
    pub genre: String,
    pub folder_path: String,
    pub file_name: String,
    pub mime_type: String,
    pub audio_spec: AudioSpec,
    pub artwork_uri: Option<String>,
    pub artwork_hash: Option<String>,
    pub seed_color_argb: Option<u32>,
    pub file_size: u64,
    pub modified_ns: i64,
    pub is_favorite: bool,
    pub date_added_seconds: i64,
    pub replay_gain_track_db: Option<f32>,
    pub replay_gain_album_db: Option<f32>,
    pub replay_gain_track_peak: Option<f32>,
    pub replay_gain_album_peak: Option<f32>,
    pub clip_start_ms: Option<u64>,
    pub clip_end_ms: Option<u64>,
    pub cue_source_path: Option<String>,
    pub play_count: u32,
    pub last_played_at_ms: i64,
    pub total_play_duration_ms: u64,
}

impl From<&Track> for TrackDto {
    fn from(t: &Track) -> Self {
        Self {
            id: t.id.0.to_string(),
            file_path: t.file_path.clone(),
            title: t.title.clone(),
            artist: t.artist.clone(),
            album: t.album.clone(),
            album_artist: t.album_artist.clone(),
            album_id: t.album_id.0.to_string(),
            duration_ms: t.duration_ms,
            track_number: t.track_number,
            disc_number: t.disc_number,
            year: t.year,
            genre: t.genre.clone(),
            folder_path: t.folder_path.clone(),
            file_name: t.file_name.clone(),
            mime_type: t.mime_type.clone(),
            audio_spec: t.audio_spec.clone(),
            artwork_uri: t.artwork_uri.clone(),
            artwork_hash: t.artwork_hash.clone(),
            seed_color_argb: t.seed_color_argb,
            file_size: t.file_size,
            modified_ns: t.modified_ns,
            is_favorite: t.is_favorite,
            date_added_seconds: t.date_added_seconds,
            replay_gain_track_db: t.replay_gain_track_db,
            replay_gain_album_db: t.replay_gain_album_db,
            replay_gain_track_peak: t.replay_gain_track_peak,
            replay_gain_album_peak: t.replay_gain_album_peak,
            clip_start_ms: t.clip_start_ms,
            clip_end_ms: t.clip_end_ms,
            cue_source_path: t.cue_source_path.clone(),
            play_count: t.play_count,
            last_played_at_ms: t.last_played_at_ms,
            total_play_duration_ms: t.total_play_duration_ms,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct AlbumSummaryDto {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub year: u32,
    pub track_count: usize,
    pub artwork_uri: Option<String>,
    pub has_hi_res: bool,
}

impl From<&AlbumSummary> for AlbumSummaryDto {
    fn from(a: &AlbumSummary) -> Self {
        Self {
            id: a.id.0.to_string(),
            title: a.title.clone(),
            artist: a.artist.clone(),
            year: a.year,
            track_count: a.track_count,
            artwork_uri: a.artwork_uri.clone(),
            has_hi_res: a.has_hi_res,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct SmartPlaylistCard {
    pub id: String,
    pub title: String,
    pub subtitle: String,
    pub track_count: usize,
    pub track_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct PlaybackSnapshotDto {
    pub status: String,
    pub is_playing: bool,
    pub position_ms: u64,
    pub duration_ms: u64,
    pub volume: f32,
    pub muted: bool,
    pub speed: f32,
    pub output_mode: AudioOutputMode,
    pub selected_device: Option<AudioDeviceInfo>,
    pub signal_path: AudioSignalPath,
    pub xrun_count: u64,
    pub error_message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct HostTelemetryDto {
    pub host_memory_mb: f64,
    pub webview_pid: u32,
    pub is_portable: bool,
    pub data_dir: String,
    pub db_path: String,
    pub artwork_cache_mb: f64,
    pub artwork_cache_files: usize,
    pub app_version: String,
    pub discord_rpc_enabled: bool,
    pub discord_status_label: String,
    pub discord_cover_art_status: String,
    pub stream_overlay_status: String,
    pub stream_overlay_port: u16,
}

#[derive(Debug, Clone, Serialize)]
pub struct SettingsDto {
    pub ambient_glow_enabled: bool,
    pub fallback_accent_hex: String,
    pub default_start_view: String,
    pub show_right_panel: bool,
    pub track_row_density: String,
    pub remember_playback_position: bool,
    pub auto_rescan_on_launch: bool,
    pub min_track_duration_sec: u32,
    pub minimize_to_tray: bool,
    pub launch_at_startup: bool,
    pub launch_minimized_to_tray: bool,
    pub discord_rpc_enabled: bool,
    pub discord_client_id: String,
    pub discord_large_image_url: String,
    pub discord_show_codec: bool,
    pub discord_cover_art_lookup_enabled: bool,
    pub stream_overlay_enabled: bool,
    pub stream_overlay_hide_when_paused: bool,
    pub stream_overlay_accent_hex: String,
    pub stream_overlay_new_songs_only: bool,
    pub stream_overlay_new_song_seconds: u32,
    pub stream_overlay_show_next: bool,
    pub stream_overlay_light_theme: bool,
    pub stream_overlay_panel_color: String,
    pub stream_overlay_panel_hex: String,
    pub stream_overlay_panel_opacity: u8,
    pub stream_overlay_show_cover: bool,
    pub stream_overlay_show_progress: bool,
    pub excluded_folders: Vec<String>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct UpdateSettingsPayload {
    pub ambient_glow_enabled: Option<bool>,
    pub fallback_accent_hex: Option<String>,
    pub default_start_view: Option<String>,
    pub show_right_panel: Option<bool>,
    pub track_row_density: Option<String>,
    pub remember_playback_position: Option<bool>,
    pub auto_rescan_on_launch: Option<bool>,
    pub min_track_duration_sec: Option<u32>,
    pub minimize_to_tray: Option<bool>,
    pub launch_at_startup: Option<bool>,
    pub launch_minimized_to_tray: Option<bool>,
    pub discord_rpc_enabled: Option<bool>,
    pub discord_client_id: Option<String>,
    pub discord_large_image_url: Option<String>,
    pub discord_show_codec: Option<bool>,
    pub discord_cover_art_lookup_enabled: Option<bool>,
    pub stream_overlay_enabled: Option<bool>,
    pub stream_overlay_hide_when_paused: Option<bool>,
    pub stream_overlay_accent_hex: Option<String>,
    pub stream_overlay_new_songs_only: Option<bool>,
    pub stream_overlay_new_song_seconds: Option<u32>,
    pub stream_overlay_show_next: Option<bool>,
    pub stream_overlay_light_theme: Option<bool>,
    pub stream_overlay_panel_color: Option<String>,
    pub stream_overlay_panel_hex: Option<String>,
    pub stream_overlay_panel_opacity: Option<u8>,
    pub stream_overlay_show_cover: Option<bool>,
    pub stream_overlay_show_progress: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
pub struct LyricWordDto {
    pub start_ms: u64,
    pub end_ms: Option<u64>,
    pub text: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct LyricLineDto {
    pub timestamp_ms: u64,
    pub text: String,
    pub words: Vec<LyricWordDto>,
    pub voice: Option<String>,
    pub is_background: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct FullStateDto {
    pub tracks: Vec<TrackDto>,
    pub albums: Vec<AlbumSummaryDto>,
    pub artists: Vec<ArtistSummary>,
    pub folders: Vec<FolderSummary>,
    pub watched_folders: Vec<String>,
    pub smart_playlists: Vec<SmartPlaylistCard>,
    pub queue_ids: Vec<String>,
    pub current_index: Option<usize>,
    pub current_track: Option<TrackDto>,
    pub shuffle_enabled: bool,
    pub repeat_mode: RepeatMode,
    pub playback: PlaybackSnapshotDto,
    pub equalizer: EqualizerSettings,
    pub eq_presets: Vec<EqPresetDto>,
    pub bode_curve: Vec<[f64; 2]>,
    pub devices: Vec<AudioDeviceInfo>,
    pub preferred_device_id: Option<String>,
    pub device_eq_profiles: Vec<DeviceEqProfile>,
    pub palette: EclipsePalette,
    pub ambient_glow_enabled: bool,
    pub settings: SettingsDto,
    pub scanning: bool,
    pub status_banner: Option<String>,
    pub host: HostTelemetryDto,
}

#[derive(Debug, Clone, Serialize)]
pub struct PlaybackTickDto {
    pub is_playing: bool,
    pub position_ms: u64,
    pub duration_ms: u64,
    pub status: String,
    pub current_track_id: Option<String>,
    pub host_memory_mb: f64,
    pub webview_pid: u32,
    pub discord_status_label: String,
    pub discord_cover_art_status: String,
    pub stream_overlay_status: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct TagEditPayload {
    pub track_id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub album_artist: String,
    pub track_number: Option<u32>,
    pub disc_number: Option<u32>,
    pub year: Option<u32>,
    pub genre: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct EclipseUiPrefs {
    pub ambient_glow_enabled: bool,
    pub fallback_accent_hex: String,
    pub default_start_view: String,
    pub show_right_panel: bool,
    pub track_row_density: String,
    pub remember_playback_position: bool,
    pub auto_rescan_on_launch: bool,
    pub min_track_duration_sec: u32,
    pub launch_minimized_to_tray: bool,
    pub discord_show_codec: bool,
    pub discord_cover_art_lookup_enabled: bool,
    pub discord_large_image_url: String,
    pub stream_overlay_enabled: bool,
    pub stream_overlay_hide_when_paused: bool,
    /// Empty when the overlay takes its accent from the album cover.
    pub stream_overlay_accent_hex: String,
    /// Show the overlay only for a few seconds after a song starts.
    pub stream_overlay_new_songs_only: bool,
    pub stream_overlay_new_song_seconds: u32,
    pub stream_overlay_show_next: bool,
    pub stream_overlay_light_theme: bool,
    /// `theme`, `cover`, or `custom`.
    pub stream_overlay_panel_color: String,
    /// The panel color for `custom`. Kept when another source is chosen.
    pub stream_overlay_panel_hex: String,
    pub stream_overlay_panel_opacity: u8,
    pub stream_overlay_show_cover: bool,
    pub stream_overlay_show_progress: bool,
    /// The dock volume from the last session, `0.0..=1.0`. While muted, the level that unmuting
    /// returns to.
    pub volume: f32,
    pub muted: bool,
    pub device_eq_profiles: Vec<DeviceEqProfile>,
}

impl Default for EclipseUiPrefs {
    fn default() -> Self {
        let overlay_look = OverlayLook::default();
        Self {
            ambient_glow_enabled: true,
            fallback_accent_hex: "#827c8c".to_owned(),
            default_start_view: "home".to_owned(),
            show_right_panel: true,
            track_row_density: "comfortable".to_owned(),
            remember_playback_position: true,
            auto_rescan_on_launch: false,
            min_track_duration_sec: 0,
            launch_minimized_to_tray: false,
            discord_show_codec: true,
            discord_large_image_url: String::new(),
            discord_cover_art_lookup_enabled: false,
            stream_overlay_enabled: false,
            stream_overlay_hide_when_paused: true,
            stream_overlay_accent_hex: String::new(),
            stream_overlay_new_songs_only: false,
            stream_overlay_new_song_seconds: 8,
            stream_overlay_show_next: false,
            stream_overlay_light_theme: false,
            stream_overlay_panel_color: "theme".to_owned(),
            stream_overlay_panel_hex: DEFAULT_OVERLAY_PANEL_HEX.to_owned(),
            stream_overlay_panel_opacity: overlay_look.panel_opacity,
            stream_overlay_show_cover: overlay_look.show_cover,
            stream_overlay_show_progress: overlay_look.show_progress,
            volume: 1.0,
            muted: false,
            device_eq_profiles: Vec::new(),
        }
    }
}

impl EclipseUiPrefs {
    /// The saved volume level and whether the app starts muted. A damaged value falls back to
    /// full volume.
    fn saved_volume(&self) -> (f32, bool) {
        let level = if self.volume.is_finite() {
            self.volume.clamp(0.0, 1.0)
        } else {
            1.0
        };
        (level, self.muted || level <= 0.01)
    }

    fn overlay_options(&self) -> OverlayOptions {
        OverlayOptions {
            look: OverlayLook {
                panel: overlay_panel(
                    self.overlay_panel_source(),
                    self.stream_overlay_light_theme,
                    None,
                ),
                panel_opacity: self.stream_overlay_panel_opacity.min(100),
                show_cover: self.stream_overlay_show_cover,
                show_progress: self.stream_overlay_show_progress,
            },
            new_song_duration: self
                .stream_overlay_new_songs_only
                .then(|| clamp_new_song_seconds(self.stream_overlay_new_song_seconds))
                .map(|seconds| Duration::from_secs(u64::from(seconds))),
        }
    }

    fn overlay_panel_source(&self) -> PanelSource {
        PanelSource::from_setting(
            &self.stream_overlay_panel_color,
            &self.stream_overlay_panel_hex,
        )
    }
}

fn clamp_new_song_seconds(seconds: u32) -> u32 {
    seconds.clamp(3, 30)
}

fn normalize_panel_color(source: &str) -> &'static str {
    match source.trim().to_ascii_lowercase().as_str() {
        "cover" => "cover",
        "custom" => "custom",
        _ => "theme",
    }
}

pub struct AppRuntimeState {
    pub tracks: Vec<Track>,
    pub albums: Vec<AlbumSummary>,
    pub artists: Vec<ArtistSummary>,
    pub folders: Vec<FolderSummary>,
    pub watched_folders: Vec<String>,
    pub queue_ids: Vec<i64>,
    pub current_index: Option<usize>,
    pub pending_resume_position_ms: Option<u64>,
    pub shuffle_enabled: bool,
    shuffle_order: Vec<usize>,
    shuffle_cursor: usize,
    pub repeat_mode: RepeatMode,
    pub logical_volume: f32,
    pub muted: bool,
    pub pre_mute_volume: f32,
    pub prefs: UserPreferences,
    pub ui_prefs: EclipseUiPrefs,
    pub devices: Vec<AudioDeviceInfo>,
    pub artwork_cache_bytes: u64,
    pub artwork_cache_files: usize,
    pub scanning: bool,
    pub status_banner: Option<String>,
}

impl AppRuntimeState {
    /// Starts at the volume and mute state of the last session.
    fn restore_volume(&mut self) {
        let (level, muted) = self.ui_prefs.saved_volume();
        self.pre_mute_volume = level;
        self.muted = muted;
        self.logical_volume = if muted { 0.0 } else { level };
    }

    /// Copies the dock volume into the UI prefs, so the next launch starts at the same level.
    fn remember_volume(&mut self) {
        self.ui_prefs.volume = if self.muted {
            self.pre_mute_volume
        } else {
            self.logical_volume
        };
        self.ui_prefs.muted = self.muted;
    }
}

pub struct EclipseBackend {
    pub storage_paths: AppStoragePaths,
    pub db: Mutex<LibraryDb>,
    pub dsp_store: Arc<DspConfigStore>,
    pub engine: PlaybackEngine,
    pub discord: DiscordRpcHost,
    pub overlay: StreamOverlay,
    pub state: Mutex<AppRuntimeState>,
    pub webview_pid: AtomicU32,
    pub quit_requested: AtomicBool,
    last_ended_track_id: Mutex<Option<i64>>,
    discord_activity_sync: Mutex<DiscordActivitySync>,
    cover_art_lookup: Mutex<PublicCoverLookup>,
    discord_cover_art_status: Mutex<&'static str>,
    initial_scan_needed: AtomicBool,
}

#[derive(Debug, Default)]
struct DiscordActivitySync {
    last_key: Option<DiscordActivityKey>,
    last_position_ms: u64,
    last_sync_at: Option<Instant>,
}

#[derive(Debug, PartialEq, Eq)]
struct DiscordActivityKey {
    has_track: bool,
    is_playing: bool,
    title: String,
    artist: String,
    album: String,
    large_image_url: String,
    quality_badge: String,
    output_mode_label: String,
    duration_ms: u64,
}

impl DiscordActivitySync {
    fn should_send(&mut self, snapshot: &DiscordActivitySnapshot, now: Instant) -> bool {
        let key = DiscordActivityKey {
            has_track: snapshot.has_track,
            is_playing: snapshot.is_playing,
            title: snapshot.title.clone(),
            artist: snapshot.artist.clone(),
            album: snapshot.album.clone(),
            large_image_url: snapshot.large_image_url.clone(),
            quality_badge: snapshot.quality_badge.clone(),
            output_mode_label: snapshot.output_mode_label.clone(),
            duration_ms: snapshot.duration_ms,
        };
        let key_changed = self.last_key.as_ref() != Some(&key);
        let expected_elapsed_ms = self.last_sync_at.map_or(0, |last| {
            u64::try_from(now.saturating_duration_since(last).as_millis()).unwrap_or(u64::MAX)
        });
        let expected_position_ms = self.last_position_ms.saturating_add(expected_elapsed_ms);
        let seek_drifted = snapshot.is_playing
            && snapshot.position_ms.abs_diff(expected_position_ms)
                > DISCORD_ACTIVITY_SEEK_THRESHOLD_MS;
        let reassert_due = self.last_sync_at.is_none_or(|last| {
            now.saturating_duration_since(last) >= DISCORD_ACTIVITY_REASSERT_INTERVAL
        });

        if !key_changed && !seek_drifted && !reassert_due {
            return false;
        }

        self.last_key = Some(key);
        self.last_position_ms = snapshot.position_ms;
        self.last_sync_at = Some(now);
        true
    }

    fn reset(&mut self) {
        *self = Self::default();
    }
}

impl EclipseBackend {
    pub fn new() -> Result<Arc<Self>, String> {
        let storage_paths = resolve_storage_paths(None);
        storage_paths.ensure_dirs().map_err(|e| e.to_string())?;

        let db = LibraryDb::open(&storage_paths.db_path).map_err(|e| e.to_string())?;
        let prefs = db.load_preferences().unwrap_or_default();
        let ui_prefs = load_eclipse_ui_prefs(&storage_paths.data_dir);

        let dsp_store = Arc::new(DspConfigStore::new());
        let is_purist = prefs.audio_output_mode == AudioOutputMode::PuristDirectBitPerfect;
        dsp_store.update_all(prefs.equalizer.clone(), is_purist, None, None, None, None);

        let engine = PlaybackEngine::new(Arc::clone(&dsp_store)).map_err(|e| e.to_string())?;
        let _ = engine.set_output_mode(prefs.audio_output_mode);
        if let Some(dev_id) = prefs.preferred_device_id.as_ref() {
            let _ = engine.set_device(Some(dev_id.clone()));
        }

        let discord = DiscordRpcHost::with_defaults(ECLIPSE_DISCORD_RPC_DEFAULTS);
        discord.configure(prefs.discord_rpc_enabled, prefs.discord_client_id.clone());

        let tracks = db.list_tracks(TrackSortOrder::TitleAsc).unwrap_or_default();
        let albums = db.list_albums().unwrap_or_default();
        let artists = db.list_artists().unwrap_or_default();
        let folders = db.list_folders().unwrap_or_default();
        let mut watched_folders = db.list_watched_folders().unwrap_or_default();

        let mut initial_scan_needed = false;
        if watched_folders.is_empty()
            && tracks.is_empty()
            && let Some(music_dir) = default_music_folder()
            && music_dir.is_dir()
        {
            let norm = FolderFilterConfig::normalize_folder_path(&music_dir.to_string_lossy());
            let _ = db.add_watched_folder(&norm, unix_epoch_ms() / 1000);
            watched_folders = db.list_watched_folders().unwrap_or_else(|_| vec![norm]);
            initial_scan_needed = true;
        }

        if ui_prefs.auto_rescan_on_launch && !watched_folders.is_empty() {
            initial_scan_needed = true;
        }

        let (queue_ids, current_index, pending_resume_position_ms, shuffle_enabled, repeat_mode) =
            if ui_prefs.remember_playback_position {
                let persisted_queue = db.load_persisted_queue().ok().flatten().unwrap_or_default();
                let valid_ids: HashMap<i64, usize> = tracks
                    .iter()
                    .enumerate()
                    .map(|(i, t)| (t.id.0, i))
                    .collect();
                let q_ids: Vec<i64> = persisted_queue
                    .track_ids
                    .iter()
                    .map(|id| id.0)
                    .filter(|id| valid_ids.contains_key(id))
                    .collect();
                let curr_idx = if q_ids.is_empty() {
                    None
                } else {
                    Some(persisted_queue.current_index.min(q_ids.len() - 1))
                };
                let resume_pos = if !q_ids.is_empty() && persisted_queue.position_ms > 0 {
                    Some(persisted_queue.position_ms)
                } else {
                    None
                };
                let _ = engine.set_speed(clamp_playback_speed(persisted_queue.speed));
                (
                    q_ids,
                    curr_idx,
                    resume_pos,
                    persisted_queue.shuffle_enabled,
                    persisted_queue.repeat_mode,
                )
            } else {
                (Vec::new(), None, None, false, RepeatMode::Off)
            };

        let devices = enumerate_render_devices().unwrap_or_default();
        let (artwork_cache_bytes, artwork_cache_files) =
            measure_dir_stats(&storage_paths.artwork_cache_dir);

        let mut runtime = AppRuntimeState {
            tracks,
            albums,
            artists,
            folders,
            watched_folders,
            queue_ids,
            current_index,
            pending_resume_position_ms,
            shuffle_enabled,
            shuffle_order: Vec::new(),
            shuffle_cursor: 0,
            repeat_mode,
            logical_volume: 1.0,
            muted: false,
            pre_mute_volume: 1.0,
            prefs,
            ui_prefs,
            devices,
            artwork_cache_bytes,
            artwork_cache_files,
            scanning: false,
            status_banner: None,
        };

        if runtime.shuffle_enabled {
            reset_shuffle_order(&mut runtime);
        }
        runtime.restore_volume();
        let _ = engine.set_volume(runtime.logical_volume);

        let overlay = StreamOverlay::new(storage_paths.artwork_cache_dir.clone());

        let backend = Arc::new(Self {
            storage_paths,
            db: Mutex::new(db),
            dsp_store,
            engine,
            discord,
            overlay,
            state: Mutex::new(runtime),
            webview_pid: AtomicU32::new(0),
            quit_requested: AtomicBool::new(false),
            last_ended_track_id: Mutex::new(None),
            discord_activity_sync: Mutex::new(DiscordActivitySync::default()),
            cover_art_lookup: Mutex::new(PublicCoverLookup::new()),
            discord_cover_art_status: Mutex::new(COVER_LOOKUP_OFF_LABEL),
            initial_scan_needed: AtomicBool::new(initial_scan_needed),
        });

        backend.sync_dsp_for_active_track();
        Ok(backend)
    }

    pub fn maybe_kick_initial_scan(self: &Arc<Self>, app: AppHandle) {
        if self.initial_scan_needed.swap(false, Ordering::AcqRel) {
            spawn_scan_thread(Arc::clone(self), Some(app));
        }
    }

    pub fn refresh_devices(&self) {
        if let Ok(devs) = enumerate_render_devices()
            && let Ok(mut guard) = self.state.lock()
        {
            guard.devices = devs;
        }
    }

    pub fn reload_library_cache(&self) {
        let Ok(db) = self.db.lock() else {
            return;
        };
        let tracks = db.list_tracks(TrackSortOrder::TitleAsc).unwrap_or_default();
        let albums = db.list_albums().unwrap_or_default();
        let artists = db.list_artists().unwrap_or_default();
        let folders = db.list_folders().unwrap_or_default();
        let watched_folders = db.list_watched_folders().unwrap_or_default();
        drop(db);

        let (artwork_cache_bytes, artwork_cache_files) =
            measure_dir_stats(&self.storage_paths.artwork_cache_dir);

        if let Ok(mut st) = self.state.lock() {
            let previous_queue = st.queue_ids.clone();
            let existing: std::collections::HashSet<i64> = tracks.iter().map(|t| t.id.0).collect();
            let old_curr_id = st
                .current_index
                .and_then(|idx| st.queue_ids.get(idx).copied());
            st.queue_ids.retain(|id| existing.contains(id));
            st.current_index = old_curr_id
                .and_then(|id| st.queue_ids.iter().position(|&q| q == id))
                .or_else(|| (!st.queue_ids.is_empty()).then_some(0));
            st.tracks = tracks;
            st.albums = albums;
            st.artists = artists;
            st.folders = folders;
            st.watched_folders = watched_folders;
            st.artwork_cache_bytes = artwork_cache_bytes;
            st.artwork_cache_files = artwork_cache_files;
            if st.queue_ids != previous_queue {
                reset_shuffle_order(&mut st);
            }
        }
    }

    fn current_track_locked(st: &AppRuntimeState) -> Option<Track> {
        let active_id = st
            .current_index
            .and_then(|idx| st.queue_ids.get(idx).copied())?;
        st.tracks.iter().find(|t| t.id.0 == active_id).cloned()
    }

    /// The track that plays when `current` ends, or `None` if playback stops or repeats it.
    fn next_track_locked(st: &mut AppRuntimeState, current: Option<&Track>) -> Option<Track> {
        let next_id = peek_queue_next(st, true).and_then(|idx| st.queue_ids.get(idx).copied())?;
        st.tracks
            .iter()
            .find(|track| track.id.0 == next_id)
            .filter(|track| current.is_none_or(|current| current.id != track.id))
            .cloned()
    }

    fn sync_dsp_for_active_track(&self) {
        let Ok(st) = self.state.lock() else {
            return;
        };
        let is_purist = st.prefs.audio_output_mode == AudioOutputMode::PuristDirectBitPerfect;
        let eq = st.prefs.equalizer.clone();
        let track = Self::current_track_locked(&st);
        drop(st);

        if let Some(t) = track {
            self.dsp_store.update_all(
                eq,
                is_purist,
                t.replay_gain_track_db,
                t.replay_gain_album_db,
                t.replay_gain_track_peak,
                t.replay_gain_album_peak,
            );
        } else {
            self.dsp_store
                .update_all(eq, is_purist, None, None, None, None);
        }
        let _ = self.engine.refresh_signal_path();
    }

    fn persist_queue(&self) {
        let Ok(st) = self.state.lock() else {
            return;
        };
        let telemetry = self.engine.telemetry();
        let position_ms = if telemetry.status == PlaybackStatus::Idle {
            st.pending_resume_position_ms
                .unwrap_or(telemetry.position_ms)
        } else {
            telemetry.position_ms
        };
        let persisted = PersistedQueueState {
            track_ids: st.queue_ids.iter().map(|&id| TrackId(id)).collect(),
            current_index: st.current_index.unwrap_or(0),
            position_ms,
            repeat_mode: st.repeat_mode,
            shuffle_enabled: st.shuffle_enabled,
            speed: telemetry.speed,
        };
        drop(st);
        if let Ok(db) = self.db.lock() {
            let _ = db.save_persisted_queue(&persisted);
        }
    }

    pub fn persist_queue_now(&self) {
        self.persist_queue();
    }

    pub fn minimize_to_tray_enabled(&self) -> bool {
        self.state
            .lock()
            .map(|s| s.prefs.minimize_to_tray)
            .unwrap_or(true)
    }

    fn save_all_prefs(&self) {
        let Ok(st) = self.state.lock() else {
            return;
        };
        let prefs = st.prefs.clone();
        let ui_prefs = st.ui_prefs.clone();
        drop(st);

        if let Ok(db) = self.db.lock() {
            let _ = db.save_preferences(&prefs);
        }
        save_eclipse_ui_prefs(&self.storage_paths.data_dir, &ui_prefs);
    }

    fn save_ui_prefs(&self) {
        let Ok(st) = self.state.lock() else {
            return;
        };
        let ui_prefs = st.ui_prefs.clone();
        drop(st);
        save_eclipse_ui_prefs(&self.storage_paths.data_dir, &ui_prefs);
    }

    fn wait_for_engine_transition(&self, expected_track_id: Option<i64>) {
        for _ in 0..12 {
            let tel = self.engine.telemetry();
            let id_matches = expected_track_id.is_none()
                || tel
                    .active_track
                    .as_ref()
                    .and_then(|r| r.track_id)
                    .is_some_and(|tid| Some(tid.0) == expected_track_id);
            if id_matches
                && matches!(
                    tel.status,
                    PlaybackStatus::Playing | PlaybackStatus::Error | PlaybackStatus::Paused
                )
            {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
    }

    fn load_and_play_current(&self) -> Result<(), String> {
        let (current, next_opt) = {
            let mut st = self
                .state
                .lock()
                .map_err(|_| "state lock poisoned".to_owned())?;
            let curr = Self::current_track_locked(&st);
            let next = Self::next_track_locked(&mut st, curr.as_ref());
            (curr, next)
        };

        if let Ok(mut ended) = self.last_ended_track_id.lock() {
            *ended = None;
        }
        self.sync_dsp_for_active_track();

        let expected_id = current.as_ref().map(|t| t.id.0);
        if let Some(track) = current {
            self.engine
                .load_and_play(track_to_request(&track))
                .map_err(|e| e.to_string())?;
            let _ = self
                .engine
                .queue_next(next_opt.as_ref().map(track_to_request));
            self.persist_queue();
            self.wait_for_engine_transition(expected_id);
        } else {
            let _ = self.engine.stop();
            self.persist_queue();
        }
        Ok(())
    }

    fn refresh_queued_next(&self) {
        let next = self.state.lock().ok().and_then(|mut st| {
            let current = Self::current_track_locked(&st);
            Self::next_track_locked(&mut st, current.as_ref())
        });
        let _ = self.engine.queue_next(next.as_ref().map(track_to_request));
    }

    pub fn play_track_by_id(&self, track_id: i64) -> Result<(), String> {
        {
            let mut st = self
                .state
                .lock()
                .map_err(|_| "state lock poisoned".to_owned())?;
            st.pending_resume_position_ms = None;
            if let Some(q_idx) = st.queue_ids.iter().position(|&id| id == track_id) {
                st.current_index = Some(q_idx);
            } else {
                let ids: Vec<i64> = st.tracks.iter().map(|t| t.id.0).collect();
                let Some(idx) = ids.iter().position(|&id| id == track_id) else {
                    return Err(format!("Track {track_id} not found"));
                };
                st.queue_ids = ids;
                st.current_index = Some(idx);
            }
            if st.shuffle_enabled {
                reset_shuffle_order(&mut st);
            }
        }
        self.load_and_play_current()
    }

    pub fn play_list(&self, track_ids: Vec<i64>, start_index: usize) -> Result<(), String> {
        {
            let mut st = self
                .state
                .lock()
                .map_err(|_| "state lock poisoned".to_owned())?;
            if track_ids.is_empty() {
                return Err("Cannot play empty track list".to_owned());
            }
            st.pending_resume_position_ms = None;
            let clamped = start_index.min(track_ids.len() - 1);
            let target_id = track_ids[clamped];
            if !st.tracks.iter().any(|t| t.id.0 == target_id) {
                return Err(format!(
                    "Track {target_id} is not present in indexed library"
                ));
            }
            st.queue_ids = track_ids;
            st.current_index = Some(clamped);
            if st.shuffle_enabled {
                reset_shuffle_order(&mut st);
            }
        }
        self.load_and_play_current()
    }

    pub fn toggle_play_pause(&self) -> Result<(), String> {
        let telemetry = self.engine.telemetry();
        match telemetry.status {
            PlaybackStatus::Playing => {
                let _ = self.engine.pause();
                std::thread::sleep(std::time::Duration::from_millis(20));
                self.persist_queue();
            }
            PlaybackStatus::Paused => {
                let _ = self.engine.play();
                std::thread::sleep(std::time::Duration::from_millis(20));
            }
            PlaybackStatus::Idle | PlaybackStatus::Stopped | PlaybackStatus::Ended => {
                let (should_play, resume_pos) = {
                    let mut st = self
                        .state
                        .lock()
                        .map_err(|_| "state lock poisoned".to_owned())?;
                    if Self::current_track_locked(&st).is_some() {
                        (true, st.pending_resume_position_ms.take())
                    } else if !st.tracks.is_empty() {
                        st.pending_resume_position_ms = None;
                        st.queue_ids = st.tracks.iter().map(|t| t.id.0).collect();
                        st.current_index = Some(0);
                        (true, None)
                    } else {
                        (false, None)
                    }
                };
                if should_play {
                    self.load_and_play_current()?;
                    if let Some(pos) = resume_pos
                        && pos > 0
                    {
                        let _ = self.engine.seek_ms(pos);
                    }
                }
            }
            PlaybackStatus::Error => {
                self.load_and_play_current()?;
            }
        }
        Ok(())
    }

    pub fn next_track_internal(&self, natural_end: bool) -> bool {
        let maybe_next = {
            let mut st = match self.state.lock() {
                Ok(g) => g,
                Err(_) => return false,
            };
            st.pending_resume_position_ms = None;
            if let Some(idx) = next_queue_index(&mut st, natural_end) {
                st.current_index = Some(idx);
                true
            } else {
                false
            }
        };
        if maybe_next {
            let _ = self.load_and_play_current();
        }
        maybe_next
    }

    pub fn prev_track_internal(&self) -> bool {
        let telemetry = self.engine.telemetry();
        if telemetry.position_ms > 3_500 {
            let _ = self.engine.seek_ms(0);
            return true;
        }
        let changed = {
            let mut st = match self.state.lock() {
                Ok(g) => g,
                Err(_) => return false,
            };
            if st.queue_ids.is_empty() {
                false
            } else {
                let curr = st.current_index.unwrap_or(0);
                if st.shuffle_enabled {
                    ensure_shuffle_order(&mut st);
                    if st.shuffle_cursor > 0 {
                        st.shuffle_cursor -= 1;
                        st.current_index = st.shuffle_order.get(st.shuffle_cursor).copied();
                        st.current_index.is_some()
                    } else if st.repeat_mode == RepeatMode::All && st.shuffle_order.len() > 1 {
                        st.shuffle_cursor = st.shuffle_order.len() - 1;
                        st.current_index = st.shuffle_order.get(st.shuffle_cursor).copied();
                        st.current_index.is_some()
                    } else {
                        false
                    }
                } else if curr > 0 {
                    st.current_index = Some(curr - 1);
                    true
                } else if st.repeat_mode == RepeatMode::All {
                    st.current_index = Some(st.queue_ids.len() - 1);
                    true
                } else {
                    false
                }
            }
        };
        if changed {
            let _ = self.load_and_play_current();
            true
        } else {
            let _ = self.engine.seek_ms(0);
            true
        }
    }

    pub fn tick_background(&self) -> (bool, PlaybackTickDto) {
        let telemetry = self.engine.telemetry();
        let mut track_advanced = false;

        let mut active_track = self
            .state
            .lock()
            .ok()
            .and_then(|st| Self::current_track_locked(&st));

        let engine_track_id = telemetry
            .active_track
            .as_ref()
            .and_then(|track| track.track_id)
            .map(|id| id.0);
        if matches!(
            telemetry.status,
            PlaybackStatus::Playing | PlaybackStatus::Paused
        ) && let (Some(engine_id), Some(previous_track)) =
            (engine_track_id, active_track.as_ref())
            && engine_id != previous_track.id.0
        {
            if let Ok(db) = self.db.lock() {
                let _ = db.record_play(
                    previous_track.id,
                    unix_epoch_ms(),
                    previous_track.duration_ms,
                );
            }
            self.reload_library_cache();
            if let Ok(mut st) = self.state.lock()
                && let Some(index) = st.queue_ids.iter().position(|&id| id == engine_id)
            {
                st.current_index = Some(index);
                if st.shuffle_enabled
                    && let Some(cursor) = st.shuffle_order.iter().position(|&item| item == index)
                {
                    st.shuffle_cursor = cursor;
                }
                track_advanced = true;
            }
            if track_advanced {
                if let Ok(mut last) = self.last_ended_track_id.lock() {
                    *last = None;
                }
                self.persist_queue();
                self.refresh_queued_next();
            }
            active_track = self
                .state
                .lock()
                .ok()
                .and_then(|st| Self::current_track_locked(&st));
        }

        if telemetry.status == PlaybackStatus::Ended
            && let Some(curr) = active_track.as_ref()
        {
            let should_advance = self
                .last_ended_track_id
                .lock()
                .map(|mut last| {
                    if *last == Some(curr.id.0) {
                        false
                    } else {
                        *last = Some(curr.id.0);
                        true
                    }
                })
                .unwrap_or(false);

            if should_advance {
                if let Ok(db) = self.db.lock() {
                    let now_ms = unix_epoch_ms();
                    let _ = db.record_play(curr.id, now_ms, telemetry.duration_ms);
                }
                self.reload_library_cache();
                track_advanced = self.next_track_internal(true);
            }
        }

        let (
            current_track,
            show_codec,
            default_image_url,
            discord_rpc_enabled,
            cover_lookup_enabled,
        ) = self
            .state
            .lock()
            .ok()
            .map(|st| {
                (
                    Self::current_track_locked(&st),
                    st.ui_prefs.discord_show_codec,
                    st.ui_prefs.discord_large_image_url.clone(),
                    st.prefs.discord_rpc_enabled,
                    st.ui_prefs.discord_cover_art_lookup_enabled,
                )
            })
            .unwrap_or((None, true, String::new(), false, false));
        self.update_stream_overlay(current_track.as_ref(), &telemetry);

        let is_playing = telemetry.status == PlaybackStatus::Playing;
        let (album_cover_url, cover_art_status) = self.discord_album_cover(
            current_track.as_ref().filter(|_| is_playing),
            discord_rpc_enabled && cover_lookup_enabled,
        );
        let large_image_url = select_discord_image_url(&default_image_url, album_cover_url);

        let discord_snap = if let Some(t) = current_track.as_ref() {
            DiscordActivitySnapshot {
                has_track: true,
                is_playing: telemetry.status == PlaybackStatus::Playing,
                title: t.title.clone(),
                artist: t.artist.clone(),
                album: t.album.clone(),
                large_image_url,
                quality_badge: if show_codec {
                    t.audio_spec.format_discord_quality()
                } else {
                    String::new()
                },
                output_mode_label: if show_codec {
                    telemetry.output_mode.label().to_owned()
                } else {
                    String::new()
                },
                position_ms: telemetry.position_ms,
                duration_ms: telemetry.duration_ms.max(t.duration_ms),
            }
        } else {
            DiscordActivitySnapshot::default()
        };
        if discord_rpc_enabled {
            let should_send = self
                .discord_activity_sync
                .lock()
                .map(|mut sync| sync.should_send(&discord_snap, Instant::now()))
                .unwrap_or(true);
            if should_send {
                self.discord.update_activity(discord_snap);
            }
        } else if let Ok(mut sync) = self.discord_activity_sync.lock() {
            sync.reset();
        }

        let tick = PlaybackTickDto {
            is_playing: telemetry.status == PlaybackStatus::Playing,
            position_ms: telemetry.position_ms,
            duration_ms: telemetry.duration_ms,
            status: status_label(telemetry.status).to_owned(),
            current_track_id: current_track.map(|t| t.id.0.to_string()),
            host_memory_mb: host_memory_mb(),
            webview_pid: self.webview_pid.load(Ordering::Acquire),
            discord_status_label: self.discord.status().label().to_owned(),
            discord_cover_art_status: cover_art_status.to_owned(),
            stream_overlay_status: self.overlay.status_label(),
        };

        (track_advanced, tick)
    }

    /// Starts or stops the streaming overlay to match Settings and gives it the current song.
    fn update_stream_overlay(&self, current_track: Option<&Track>, telemetry: &PlaybackTelemetry) {
        let Ok(mut st) = self.state.lock() else {
            return;
        };
        let enabled = st.ui_prefs.stream_overlay_enabled;
        let hide_when_paused = st.ui_prefs.stream_overlay_hide_when_paused;
        let options = st.ui_prefs.overlay_options();
        let panel_source = st.ui_prefs.overlay_panel_source();
        let light_theme = st.ui_prefs.stream_overlay_light_theme;
        let custom_accent = st.ui_prefs.stream_overlay_accent_hex.clone();
        let fallback_accent = st.ui_prefs.fallback_accent_hex.clone();
        let next = if enabled && st.ui_prefs.stream_overlay_show_next {
            Self::next_track_locked(&mut st, current_track).map(|track| NextSong {
                title: track.title,
                artist: track.artist,
            })
        } else {
            None
        };
        drop(st);

        self.overlay.sync(enabled);
        self.overlay.set_options(options);
        let is_playing = telemetry.status == PlaybackStatus::Playing;
        let is_paused = telemetry.status == PlaybackStatus::Paused;
        let song = current_track
            .filter(|_| enabled && (is_playing || (is_paused && !hide_when_paused)))
            .map(|track| {
                // Right after a track change the engine can still report the previous song.
                let engine_is_on_track = telemetry
                    .active_track
                    .as_ref()
                    .and_then(|request| request.track_id)
                    .is_none_or(|id| id == track.id);
                let cover_color = track
                    .seed_color_argb
                    .filter(|_| track.artwork_hash.is_some());
                let panel = overlay_panel(panel_source, light_theme, cover_color);
                NowPlaying {
                    track_id: track.id.0,
                    file_path: PathBuf::from(&track.file_path),
                    title: track.title.clone(),
                    artist: track.artist.clone(),
                    artwork_hash: track.artwork_hash.clone(),
                    accent_hex: overlay_accent(
                        &custom_accent,
                        cover_color,
                        &fallback_accent,
                        panel.is_light,
                    ),
                    panel,
                    is_playing,
                    position_ms: if engine_is_on_track {
                        telemetry.position_ms
                    } else {
                        0
                    },
                    duration_ms: if engine_is_on_track && telemetry.duration_ms > 0 {
                        telemetry.duration_ms
                    } else {
                        track.duration_ms
                    },
                    speed: telemetry.speed,
                    next,
                }
            });
        self.overlay.show(song);
    }

    /// Returns the public cover for the playing album, if one is known, and a status for Settings.
    ///
    /// Nothing is looked up unless the user enabled it and Discord is connected.
    fn discord_album_cover(
        &self,
        playing_track: Option<&Track>,
        enabled: bool,
    ) -> (Option<String>, &'static str) {
        let Ok(mut lookup) = self.cover_art_lookup.lock() else {
            return (None, COVER_LOOKUP_OFF_LABEL);
        };
        lookup.set_enabled(enabled);
        let discord_connected = !matches!(
            self.discord.status(),
            DiscordRpcStatus::Disabled
                | DiscordRpcStatus::MissingClientId
                | DiscordRpcStatus::WaitingForDiscord
        );
        let (cover_url, status) = match playing_track {
            _ if !enabled => (None, COVER_LOOKUP_OFF_LABEL),
            Some(track) if discord_connected => {
                let artist = if track.album_artist.trim().is_empty() {
                    &track.artist
                } else {
                    &track.album_artist
                };
                let cover_url = lookup.image_for(artist, &track.album);
                (cover_url, lookup.status_label())
            }
            Some(_) => {
                lookup.clear_active_album();
                (None, "Album cover: waiting for Discord")
            }
            None => {
                lookup.clear_active_album();
                (None, "Album cover: waiting for playback")
            }
        };
        if let Ok(mut current) = self.discord_cover_art_status.lock() {
            *current = status;
        }
        (cover_url, status)
    }

    pub fn build_full_state(&self) -> FullStateDto {
        let telemetry = self.engine.telemetry();
        let st = self.state.lock().expect("state mutex poisoned");
        let current_track = Self::current_track_locked(&st);

        let now_ms = unix_epoch_ms();
        let smart_playlists: Vec<SmartPlaylistCard> = SmartPlaylistType::ALL
            .iter()
            .map(|&kind| {
                let id = match kind {
                    SmartPlaylistType::RecentlyPlayed => "recently_played",
                    SmartPlaylistType::MostPlayed => "most_played",
                    SmartPlaylistType::ForgottenGems => "forgotten_gems",
                    SmartPlaylistType::HiResCollection => "hi_res",
                    SmartPlaylistType::Favorites => "favorites",
                };
                let matching = tracks_for_smart_playlist(kind, &st.tracks, now_ms);
                let track_ids: Vec<String> =
                    matching.into_iter().map(|t| t.id.0.to_string()).collect();
                SmartPlaylistCard {
                    id: id.to_owned(),
                    title: kind.title().to_owned(),
                    subtitle: kind.subtitle().to_owned(),
                    track_count: track_ids.len(),
                    track_ids,
                }
            })
            .collect();

        let eq_presets = BUILT_IN_EQ_PRESETS
            .iter()
            .map(|p| EqPresetDto {
                name: p.name.to_owned(),
                band_gains_db: p.band_gains_db.to_vec(),
                preamp_db: p.preamp_db,
            })
            .collect();

        let is_purist = st.prefs.audio_output_mode == AudioOutputMode::PuristDirectBitPerfect;
        let bode_curve = compute_bode_curve(&st.prefs.equalizer, is_purist);
        let palette =
            extract_eclipse_palette(current_track.as_ref().and_then(|t| t.seed_color_argb));
        let position_ms = if telemetry.status == PlaybackStatus::Idle {
            st.pending_resume_position_ms
                .unwrap_or(telemetry.position_ms)
        } else {
            telemetry.position_ms
        };
        let duration_ms = if telemetry.duration_ms > 0 {
            telemetry.duration_ms
        } else {
            current_track.as_ref().map(|t| t.duration_ms).unwrap_or(0)
        };
        let artwork_cache_mb =
            ((st.artwork_cache_bytes as f64 / (1024.0 * 1024.0)) * 10.0).round() / 10.0;
        let settings = SettingsDto {
            ambient_glow_enabled: st.ui_prefs.ambient_glow_enabled,
            fallback_accent_hex: st.ui_prefs.fallback_accent_hex.clone(),
            default_start_view: st.ui_prefs.default_start_view.clone(),
            show_right_panel: st.ui_prefs.show_right_panel,
            track_row_density: st.ui_prefs.track_row_density.clone(),
            remember_playback_position: st.ui_prefs.remember_playback_position,
            auto_rescan_on_launch: st.ui_prefs.auto_rescan_on_launch,
            min_track_duration_sec: st.ui_prefs.min_track_duration_sec,
            minimize_to_tray: st.prefs.minimize_to_tray,
            launch_at_startup: is_launch_at_startup_enabled(),
            launch_minimized_to_tray: st.ui_prefs.launch_minimized_to_tray,
            discord_rpc_enabled: st.prefs.discord_rpc_enabled,
            discord_client_id: st.prefs.discord_client_id.clone(),
            discord_large_image_url: discord_image_url_for_settings(
                &st.ui_prefs.discord_large_image_url,
            ),
            discord_show_codec: st.ui_prefs.discord_show_codec,
            discord_cover_art_lookup_enabled: st.ui_prefs.discord_cover_art_lookup_enabled,
            stream_overlay_enabled: st.ui_prefs.stream_overlay_enabled,
            stream_overlay_hide_when_paused: st.ui_prefs.stream_overlay_hide_when_paused,
            stream_overlay_accent_hex: st.ui_prefs.stream_overlay_accent_hex.clone(),
            stream_overlay_new_songs_only: st.ui_prefs.stream_overlay_new_songs_only,
            stream_overlay_new_song_seconds: st.ui_prefs.stream_overlay_new_song_seconds,
            stream_overlay_show_next: st.ui_prefs.stream_overlay_show_next,
            stream_overlay_light_theme: st.ui_prefs.stream_overlay_light_theme,
            stream_overlay_panel_color: st.ui_prefs.stream_overlay_panel_color.clone(),
            stream_overlay_panel_hex: st.ui_prefs.stream_overlay_panel_hex.clone(),
            stream_overlay_panel_opacity: st.ui_prefs.stream_overlay_panel_opacity,
            stream_overlay_show_cover: st.ui_prefs.stream_overlay_show_cover,
            stream_overlay_show_progress: st.ui_prefs.stream_overlay_show_progress,
            excluded_folders: st.prefs.folder_filter.excluded_folders.clone(),
        };

        FullStateDto {
            tracks: st.tracks.iter().map(TrackDto::from).collect(),
            albums: st.albums.iter().map(AlbumSummaryDto::from).collect(),
            artists: st.artists.clone(),
            folders: st.folders.clone(),
            watched_folders: st.watched_folders.clone(),
            smart_playlists,
            queue_ids: st.queue_ids.iter().map(|id| id.to_string()).collect(),
            current_index: st.current_index,
            current_track: current_track.as_ref().map(TrackDto::from),
            shuffle_enabled: st.shuffle_enabled,
            repeat_mode: st.repeat_mode,
            playback: PlaybackSnapshotDto {
                status: status_label(telemetry.status).to_owned(),
                is_playing: telemetry.status == PlaybackStatus::Playing,
                position_ms,
                duration_ms,
                volume: st.logical_volume,
                muted: st.muted,
                speed: telemetry.speed,
                output_mode: telemetry.output_mode,
                selected_device: telemetry.selected_device.clone(),
                signal_path: telemetry.signal_path.clone(),
                xrun_count: telemetry.xrun_count,
                error_message: telemetry.error_message.clone(),
            },
            equalizer: st.prefs.equalizer.clone(),
            eq_presets,
            bode_curve,
            devices: st.devices.clone(),
            preferred_device_id: st.prefs.preferred_device_id.clone(),
            device_eq_profiles: st.ui_prefs.device_eq_profiles.clone(),
            palette,
            ambient_glow_enabled: st.ui_prefs.ambient_glow_enabled,
            settings,
            scanning: st.scanning,
            status_banner: st.status_banner.clone(),
            host: HostTelemetryDto {
                host_memory_mb: host_memory_mb(),
                webview_pid: self.webview_pid.load(Ordering::Acquire),
                is_portable: self.storage_paths.is_portable,
                data_dir: self.storage_paths.data_dir.to_string_lossy().into_owned(),
                db_path: self.storage_paths.db_path.to_string_lossy().into_owned(),
                artwork_cache_mb,
                artwork_cache_files: st.artwork_cache_files,
                app_version: env!("CARGO_PKG_VERSION").to_owned(),
                discord_rpc_enabled: st.prefs.discord_rpc_enabled,
                discord_status_label: self.discord.status().label().to_owned(),
                discord_cover_art_status: self
                    .discord_cover_art_status
                    .lock()
                    .map_or(COVER_LOOKUP_OFF_LABEL, |status| *status)
                    .to_owned(),
                stream_overlay_status: self.overlay.status_label(),
                stream_overlay_port: OVERLAY_PORT,
            },
        }
    }
}

pub fn emit_state_if_open(app: &AppHandle, backend: &Arc<EclipseBackend>) {
    if app.get_webview_window("main").is_some() {
        let dto = backend.build_full_state();
        let _ = app.emit("eclipse://state", dto);
    }
}

pub fn open_external_paths_and_scan(
    backend: &Arc<EclipseBackend>,
    paths: &[PathBuf],
    app: Option<&AppHandle>,
) {
    if paths.is_empty() {
        return;
    }

    let mut dir_added = false;
    let mut scanned_tracks = Vec::new();

    for path in paths {
        if path.is_dir() {
            let norm = FolderFilterConfig::normalize_folder_path(&path.to_string_lossy());
            if let Ok(db) = backend.db.lock() {
                let _ = db.add_watched_folder(&norm, unix_epoch_ms() / 1000);
            }
            dir_added = true;
        } else if path.is_file() && is_supported_audio_file(path) {
            match scan_single_audio_file(path, Some(&backend.storage_paths.artwork_cache_dir), None)
            {
                Ok(t) => scanned_tracks.push(t),
                Err(err) => {
                    if let Ok(mut st) = backend.state.lock() {
                        st.status_banner = Some(format!(
                            "Skipped {}: {err}",
                            path.file_name().and_then(|s| s.to_str()).unwrap_or("file")
                        ));
                    }
                }
            }
        }
    }

    if !scanned_tracks.is_empty() {
        if let Ok(mut db) = backend.db.lock() {
            let _ = db.upsert_tracks_batch(&scanned_tracks);
        }
        backend.reload_library_cache();
        let ids: Vec<i64> = scanned_tracks.iter().map(|t| t.id.0).collect();
        let _ = backend.play_list(ids, 0);
    } else if dir_added {
        backend.reload_library_cache();
    }

    if dir_added {
        spawn_scan_thread(Arc::clone(backend), app.cloned());
    } else if let Some(handle) = app {
        emit_state_if_open(handle, backend);
    }
}

pub fn spawn_scan_thread(backend: Arc<EclipseBackend>, app: Option<AppHandle>) {
    {
        let Ok(mut st) = backend.state.lock() else {
            return;
        };
        if st.scanning {
            return;
        }
        st.scanning = true;
        st.status_banner = Some("Scanning watched music folders...".to_owned());
    }
    if let Some(handle) = app.as_ref() {
        emit_state_if_open(handle, &backend);
    }

    std::thread::Builder::new()
        .name("eclipse-scanner".to_owned())
        .spawn(move || {
            let (root_folders, filter) = {
                let st = backend.state.lock().expect("state mutex");
                let roots = st
                    .watched_folders
                    .iter()
                    .map(PathBuf::from)
                    .collect::<Vec<_>>();
                (roots, st.prefs.folder_filter.clone())
            };

            let cfg = ScanConfig {
                root_folders,
                filter,
                artwork_cache_dir: Some(backend.storage_paths.artwork_cache_dir.clone()),
                parse_cue_sheets: true,
            };

            let report = {
                let mut db = backend.db.lock().expect("db mutex");
                scan_library(&mut db, &cfg)
            };

            backend.reload_library_cache();
            if let Ok(mut st) = backend.state.lock() {
                st.scanning = false;
                st.status_banner = match report {
                    Ok(r) => Some(format!(
                        "Indexed {} tracks ({} scanned, {} unchanged)",
                        st.tracks.len(),
                        r.scanned_tracks,
                        r.skipped_unchanged
                    )),
                    Err(err) => Some(format!("Scan failed: {err}")),
                };
            }

            if let Some(handle) = app.as_ref() {
                emit_state_if_open(handle, &backend);
            }
        })
        .ok();
}

fn load_eclipse_ui_prefs(data_dir: &Path) -> EclipseUiPrefs {
    let path = data_dir.join(ECLIPSE_UI_PREFS_FILE);
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str::<EclipseUiPrefs>(&raw).ok())
        .unwrap_or_default()
}

fn select_discord_image_url(saved_url: &str, album_cover_url: Option<String>) -> String {
    album_cover_url.unwrap_or_else(|| saved_discord_image_url(saved_url))
}

fn saved_discord_image_url(saved_url: &str) -> String {
    let saved_url = saved_url.trim();
    if saved_url.is_empty()
        || saved_url.eq_ignore_ascii_case(LEGACY_ECLIPSE_RIM_GIF_URL)
        || validate_discord_image_url(saved_url).is_err()
    {
        String::new()
    } else {
        saved_url.to_owned()
    }
}

fn discord_image_url_for_settings(saved_url: &str) -> String {
    if saved_url
        .trim()
        .eq_ignore_ascii_case(LEGACY_ECLIPSE_RIM_GIF_URL)
    {
        String::new()
    } else {
        saved_url.to_owned()
    }
}

#[cfg(test)]
fn is_valid_discord_large_image_url(raw: &str) -> bool {
    validate_discord_image_url(raw).is_ok()
}

fn save_eclipse_ui_prefs(data_dir: &Path, prefs: &EclipseUiPrefs) {
    let path = data_dir.join(ECLIPSE_UI_PREFS_FILE);
    if let Ok(json) = serde_json::to_string_pretty(prefs) {
        let _ = fs::write(path, json);
    }
}

fn normalize_device_key(name: &str) -> String {
    name.split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_ascii_lowercase()
}

fn track_to_request(track: &Track) -> PlaybackRequest {
    PlaybackRequest {
        file_path: PathBuf::from(&track.file_path),
        track_id: Some(track.id),
        title: track.title.clone(),
        artist: track.artist.clone(),
        album: track.album.clone(),
        clip_start_ms: track.clip_start_ms,
        clip_end_ms: track.clip_end_ms,
        replay_gain_track_db: track.replay_gain_track_db,
        replay_gain_album_db: track.replay_gain_album_db,
        replay_gain_track_peak: track.replay_gain_track_peak,
        replay_gain_album_peak: track.replay_gain_album_peak,
    }
}

fn status_label(status: PlaybackStatus) -> &'static str {
    match status {
        PlaybackStatus::Idle => "Idle",
        PlaybackStatus::Playing => "Playing",
        PlaybackStatus::Paused => "Paused",
        PlaybackStatus::Stopped => "Stopped",
        PlaybackStatus::Ended => "Ended",
        PlaybackStatus::Error => "Error",
    }
}

fn unix_epoch_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn reset_shuffle_order(st: &mut AppRuntimeState) {
    st.shuffle_order.clear();
    st.shuffle_cursor = 0;
    if !st.shuffle_enabled || st.queue_ids.is_empty() {
        return;
    }

    let current = st
        .current_index
        .unwrap_or(0)
        .min(st.queue_ids.len().saturating_sub(1));
    let mut order: Vec<usize> = (0..st.queue_ids.len())
        .filter(|&index| index != current)
        .collect();
    let mut seed = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos() as u64)
        .unwrap_or(1)
        ^ ((current as u64) << 32)
        ^ st.queue_ids.len() as u64;
    if seed == 0 {
        seed = 0x9E37_79B9_7F4A_7C15;
    }
    for index in (1..order.len()).rev() {
        seed ^= seed << 13;
        seed ^= seed >> 7;
        seed ^= seed << 17;
        order.swap(index, (seed as usize) % (index + 1));
    }
    order.insert(0, current);
    st.shuffle_order = order;
}

fn ensure_shuffle_order(st: &mut AppRuntimeState) {
    if !st.shuffle_enabled || st.queue_ids.is_empty() {
        st.shuffle_order.clear();
        st.shuffle_cursor = 0;
        return;
    }
    let current = st
        .current_index
        .unwrap_or(0)
        .min(st.queue_ids.len().saturating_sub(1));
    if st.shuffle_order.len() != st.queue_ids.len()
        || st.shuffle_order.get(st.shuffle_cursor) != Some(&current)
    {
        reset_shuffle_order(st);
    }
}

fn peek_queue_next(st: &mut AppRuntimeState, for_preload: bool) -> Option<usize> {
    let len = st.queue_ids.len();
    if len == 0 {
        return None;
    }
    let curr = st.current_index.unwrap_or(0).min(len - 1);
    if for_preload && st.repeat_mode == RepeatMode::One {
        return None;
    }
    if st.shuffle_enabled {
        ensure_shuffle_order(st);
        if st.shuffle_cursor + 1 >= st.shuffle_order.len() {
            if st.repeat_mode != RepeatMode::All || len <= 1 {
                return None;
            }
            reset_shuffle_order(st);
        }
        return st.shuffle_order.get(st.shuffle_cursor + 1).copied();
    }
    if curr + 1 < len {
        Some(curr + 1)
    } else if st.repeat_mode == RepeatMode::All {
        Some(0)
    } else {
        None
    }
}

fn next_queue_index(st: &mut AppRuntimeState, natural_end: bool) -> Option<usize> {
    let len = st.queue_ids.len();
    if len == 0 {
        return None;
    }
    let curr = st.current_index.unwrap_or(0).min(len - 1);
    if natural_end && st.repeat_mode == RepeatMode::One {
        return Some(curr);
    }
    let next = peek_queue_next(st, false)?;
    if st.shuffle_enabled
        && let Some(cursor) = st.shuffle_order.iter().position(|&index| index == next)
    {
        st.shuffle_cursor = cursor;
    }
    Some(next)
}

pub fn compute_bode_curve(settings: &EqualizerSettings, is_purist: bool) -> Vec<[f64; 2]> {
    let mut biquad = BiquadDspEngine::new();
    let _ = biquad.configure(48_000, 2);
    let snap = DspConfigSnapshot {
        version: 1,
        settings: settings.clone(),
        bypassed: is_purist,
        ..DspConfigSnapshot::default()
    };
    biquad.update_from_snapshot(&snap);

    const POINTS: usize = 64;
    let f_min = 20.0_f64.ln();
    let f_max = 20_000.0_f64.ln();
    (0..POINTS)
        .map(|i| {
            let t = i as f64 / (POINTS - 1) as f64;
            let freq = (f_min + t * (f_max - f_min)).exp();
            let db = biquad.compute_magnitude_response_db(freq);
            [freq, db]
        })
        .collect()
}

pub fn host_memory_mb() -> f64 {
    use std::mem::size_of;
    use windows::Win32::System::ProcessStatus::{GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS};
    use windows::Win32::System::Threading::GetCurrentProcess;

    let mut counters = PROCESS_MEMORY_COUNTERS::default();
    let ok = unsafe {
        GetProcessMemoryInfo(
            GetCurrentProcess(),
            &raw mut counters,
            size_of::<PROCESS_MEMORY_COUNTERS>() as u32,
        )
    };
    if ok.is_ok() {
        let mb = counters.WorkingSetSize as f64 / (1024.0 * 1024.0);
        (mb * 10.0).round() / 10.0
    } else {
        0.0
    }
}

const WINDOWS_RUN_SUBKEY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const WINDOWS_RUN_VALUE: &str = "LunariaEclipse";

fn to_wide_null(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

pub fn is_launch_at_startup_enabled() -> bool {
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{
        HKEY, HKEY_CURRENT_USER, KEY_QUERY_VALUE, RegCloseKey, RegOpenKeyExW, RegQueryValueExW,
    };
    use windows::core::PCWSTR;

    let subkey = to_wide_null(WINDOWS_RUN_SUBKEY);
    let value = to_wide_null(WINDOWS_RUN_VALUE);
    let mut hkey = HKEY::default();
    let open_res = unsafe {
        RegOpenKeyExW(
            HKEY_CURRENT_USER,
            PCWSTR(subkey.as_ptr()),
            None,
            KEY_QUERY_VALUE,
            &raw mut hkey,
        )
    };
    if open_res != ERROR_SUCCESS {
        return false;
    }
    let mut cb_data = 0u32;
    let query_res = unsafe {
        RegQueryValueExW(
            hkey,
            PCWSTR(value.as_ptr()),
            None,
            None,
            None,
            Some(&raw mut cb_data),
        )
    };
    unsafe {
        let _ = RegCloseKey(hkey);
    }
    query_res == ERROR_SUCCESS && cb_data > 0
}

pub fn set_launch_at_startup(enabled: bool, minimized: bool) -> Result<(), String> {
    use windows::Win32::Foundation::{ERROR_FILE_NOT_FOUND, ERROR_SUCCESS};
    use windows::Win32::System::Registry::{
        HKEY, HKEY_CURRENT_USER, KEY_SET_VALUE, REG_SZ, RegCloseKey, RegDeleteValueW,
        RegOpenKeyExW, RegSetValueExW,
    };
    use windows::core::PCWSTR;

    let subkey = to_wide_null(WINDOWS_RUN_SUBKEY);
    let value = to_wide_null(WINDOWS_RUN_VALUE);
    let mut hkey = HKEY::default();
    let open_res = unsafe {
        RegOpenKeyExW(
            HKEY_CURRENT_USER,
            PCWSTR(subkey.as_ptr()),
            None,
            KEY_SET_VALUE,
            &raw mut hkey,
        )
    };
    if open_res != ERROR_SUCCESS {
        return Err(format!(
            "Failed to open Windows Run key (code {})",
            open_res.0
        ));
    }

    let res = if enabled {
        let exe = std::env::current_exe().map_err(|e| {
            unsafe {
                let _ = RegCloseKey(hkey);
            }
            e.to_string()
        })?;
        let cmd = if minimized {
            format!("\"{}\" --minimized", exe.display())
        } else {
            format!("\"{}\"", exe.display())
        };
        let wide = to_wide_null(&cmd);
        let bytes: Vec<u8> = wide.iter().flat_map(|w| w.to_le_bytes()).collect();
        let set_res =
            unsafe { RegSetValueExW(hkey, PCWSTR(value.as_ptr()), None, REG_SZ, Some(&bytes)) };
        if set_res == ERROR_SUCCESS {
            Ok(())
        } else {
            Err(format!(
                "Failed to write startup registry value (code {})",
                set_res.0
            ))
        }
    } else {
        let del_res = unsafe { RegDeleteValueW(hkey, PCWSTR(value.as_ptr())) };
        if del_res == ERROR_SUCCESS || del_res == ERROR_FILE_NOT_FOUND {
            Ok(())
        } else {
            Err(format!(
                "Failed to remove startup registry value (code {})",
                del_res.0
            ))
        }
    };

    unsafe {
        let _ = RegCloseKey(hkey);
    }
    res
}

pub fn measure_dir_stats(dir: &Path) -> (u64, usize) {
    let Ok(entries) = fs::read_dir(dir) else {
        return (0, 0);
    };
    let mut total_bytes = 0u64;
    let mut file_count = 0usize;
    for entry in entries.flatten() {
        if let Ok(meta) = entry.metadata()
            && meta.is_file()
        {
            total_bytes = total_bytes.saturating_add(meta.len());
            file_count += 1;
        }
    }
    (total_bytes, file_count)
}

fn is_valid_hex_color(raw: &str) -> bool {
    let s = raw.trim();
    s.len() == 7 && s.starts_with('#') && s[1..].bytes().all(|b| b.is_ascii_hexdigit())
}

fn parse_track_id(raw: &str) -> Result<i64, String> {
    raw.trim()
        .parse::<i64>()
        .map_err(|_| format!("Invalid track ID: {raw}"))
}

#[tauri::command]
pub fn get_full_state(state: State<'_, Arc<EclipseBackend>>) -> FullStateDto {
    state.refresh_devices();
    state.build_full_state()
}

#[tauri::command]
pub fn get_lyrics(state: State<'_, Arc<EclipseBackend>>, track_id: String) -> Vec<LyricLineDto> {
    let Ok(parsed_id) = parse_track_id(&track_id) else {
        return Vec::new();
    };
    let path_opt = state.state.lock().ok().and_then(|st| {
        st.tracks
            .iter()
            .find(|t| t.id.0 == parsed_id)
            .map(|t| t.file_path.clone())
    });
    let Some(file_path) = path_opt else {
        return Vec::new();
    };
    load_local_lyrics(Path::new(&file_path))
        .map(|doc| {
            doc.lines
                .into_iter()
                .map(|l| LyricLineDto {
                    timestamp_ms: l.timestamp_ms,
                    text: l.text,
                    words: l
                        .words
                        .into_iter()
                        .map(|w| LyricWordDto {
                            start_ms: w.start_ms,
                            end_ms: w.end_ms,
                            text: w.text,
                        })
                        .collect(),
                    voice: l.voice,
                    is_background: l.is_background,
                })
                .collect()
        })
        .unwrap_or_default()
}

#[tauri::command]
pub fn search_tracks(
    state: State<'_, Arc<EclipseBackend>>,
    query: String,
    filters: Vec<String>,
) -> Vec<TrackDto> {
    let chips: Vec<SearchFilterChip> = filters
        .iter()
        .filter_map(|f| match f.to_ascii_lowercase().as_str() {
            "hires" | "hi_res" | "hi-res" => Some(SearchFilterChip::HiRes),
            "lossless" => Some(SearchFilterChip::Lossless),
            "flac" => Some(SearchFilterChip::Flac),
            "favorites" | "favs" => Some(SearchFilterChip::Favorites),
            _ => None,
        })
        .collect();
    let criteria = SearchCriteria {
        query,
        filters: chips,
    };
    state
        .db
        .lock()
        .ok()
        .and_then(|db| db.search_tracks(&criteria, 1_000).ok())
        .map(|tracks| tracks.iter().map(TrackDto::from).collect())
        .unwrap_or_default()
}

#[tauri::command]
pub fn play_track(
    state: State<'_, Arc<EclipseBackend>>,
    track_id: String,
) -> Result<FullStateDto, String> {
    let id = parse_track_id(&track_id)?;
    state.play_track_by_id(id)?;
    Ok(state.build_full_state())
}

#[tauri::command]
pub fn play_track_list(
    state: State<'_, Arc<EclipseBackend>>,
    track_ids: Vec<String>,
    start_index: usize,
) -> Result<FullStateDto, String> {
    let parsed_ids = track_ids
        .iter()
        .map(|raw| parse_track_id(raw))
        .collect::<Result<Vec<i64>, String>>()?;
    state.play_list(parsed_ids, start_index)?;
    Ok(state.build_full_state())
}

#[tauri::command]
pub fn toggle_play(state: State<'_, Arc<EclipseBackend>>) -> Result<FullStateDto, String> {
    state.toggle_play_pause()?;
    Ok(state.build_full_state())
}

#[tauri::command]
pub fn next_track(state: State<'_, Arc<EclipseBackend>>) -> FullStateDto {
    state.next_track_internal(false);
    state.build_full_state()
}

#[tauri::command]
pub fn prev_track(state: State<'_, Arc<EclipseBackend>>) -> FullStateDto {
    state.prev_track_internal();
    state.build_full_state()
}

#[tauri::command]
pub fn seek_ms(state: State<'_, Arc<EclipseBackend>>, position_ms: u64) -> FullStateDto {
    if state.engine.telemetry().status == PlaybackStatus::Idle {
        if let Ok(mut st) = state.state.lock() {
            st.pending_resume_position_ms = Some(position_ms);
        }
        state.persist_queue();
    } else {
        let _ = state.engine.seek_ms(position_ms);
    }
    state.build_full_state()
}

/// Sets the dock volume. The slider calls this on every step of a drag, so it writes the volume to
/// disk only when `save` is set, once the slider is released.
#[tauri::command]
pub fn set_volume(state: State<'_, Arc<EclipseBackend>>, volume: f32, save: Option<bool>) {
    let clamped = volume.clamp(0.0, 1.0);
    if let Ok(mut st) = state.state.lock() {
        st.logical_volume = clamped;
        if clamped > 0.01 {
            st.pre_mute_volume = clamped;
            st.muted = false;
        } else {
            st.muted = true;
        }
        st.remember_volume();
    }
    let _ = state.engine.set_volume(clamped);
    if save == Some(true) {
        state.save_ui_prefs();
    }
}

#[tauri::command]
pub fn toggle_mute(state: State<'_, Arc<EclipseBackend>>) -> FullStateDto {
    let next_vol = {
        let mut st = state.state.lock().expect("state mutex");
        let next_vol = if st.muted {
            st.muted = false;
            let restored = st.pre_mute_volume.max(0.05);
            st.logical_volume = restored;
            restored
        } else {
            if st.logical_volume > 0.01 {
                st.pre_mute_volume = st.logical_volume;
            }
            st.muted = true;
            st.logical_volume = 0.0;
            0.0
        };
        st.remember_volume();
        next_vol
    };
    let _ = state.engine.set_volume(next_vol);
    state.save_ui_prefs();
    state.build_full_state()
}

#[tauri::command]
pub fn set_speed(state: State<'_, Arc<EclipseBackend>>, speed: f32) -> FullStateDto {
    let _ = state.engine.set_speed(clamp_playback_speed(speed));
    state.persist_queue();
    state.build_full_state()
}

#[tauri::command]
pub fn toggle_shuffle(state: State<'_, Arc<EclipseBackend>>) -> FullStateDto {
    if let Ok(mut st) = state.state.lock() {
        st.shuffle_enabled = !st.shuffle_enabled;
        reset_shuffle_order(&mut st);
    }
    state.persist_queue();
    state.refresh_queued_next();
    state.build_full_state()
}

#[tauri::command]
pub fn cycle_repeat(state: State<'_, Arc<EclipseBackend>>) -> FullStateDto {
    if let Ok(mut st) = state.state.lock() {
        st.repeat_mode = st.repeat_mode.next();
    }
    state.persist_queue();
    state.refresh_queued_next();
    state.build_full_state()
}

#[tauri::command]
pub fn toggle_favorite(
    state: State<'_, Arc<EclipseBackend>>,
    track_id: String,
) -> Result<FullStateDto, String> {
    let parsed_id = parse_track_id(&track_id)?;
    let new_fav = {
        let st = state
            .state
            .lock()
            .map_err(|_| "state mutex poisoned".to_owned())?;
        let cur = st
            .tracks
            .iter()
            .find(|t| t.id.0 == parsed_id)
            .map(|t| t.is_favorite)
            .unwrap_or(false);
        !cur
    };
    if let Ok(db) = state.db.lock() {
        let _ = db.set_favorite(TrackId(parsed_id), new_fav);
    }
    state.reload_library_cache();
    Ok(state.build_full_state())
}

#[tauri::command]
pub fn remove_from_queue(state: State<'_, Arc<EclipseBackend>>, index: usize) -> FullStateDto {
    let mut should_reload_audio = false;
    {
        let mut st = state.state.lock().expect("state mutex");
        if index < st.queue_ids.len() {
            st.queue_ids.remove(index);
            if st.queue_ids.is_empty() {
                st.current_index = None;
                should_reload_audio = true;
            } else if let Some(curr) = st.current_index {
                if index < curr {
                    st.current_index = Some(curr - 1);
                } else if index == curr {
                    st.current_index = Some(curr.min(st.queue_ids.len() - 1));
                    should_reload_audio = true;
                }
            }
        }
    }
    if should_reload_audio {
        let _ = state.load_and_play_current();
    } else {
        state.persist_queue();
    }
    state.build_full_state()
}

#[tauri::command]
pub fn clear_queue(state: State<'_, Arc<EclipseBackend>>) -> FullStateDto {
    if let Ok(mut st) = state.state.lock() {
        st.queue_ids.clear();
        st.current_index = None;
        st.pending_resume_position_ms = None;
    }
    let _ = state.engine.stop();
    state.sync_dsp_for_active_track();
    state.persist_queue();
    state.build_full_state()
}

#[tauri::command]
pub async fn add_folder_dialog(
    app: AppHandle,
    state: State<'_, Arc<EclipseBackend>>,
) -> Result<FullStateDto, String> {
    let picked = tauri::async_runtime::spawn_blocking(|| rfd::FileDialog::new().pick_folder())
        .await
        .map_err(|e| e.to_string())?;

    if let Some(folder) = picked {
        let norm = FolderFilterConfig::normalize_folder_path(&folder.to_string_lossy());
        if let Ok(db) = state.db.lock() {
            let _ = db.add_watched_folder(&norm, unix_epoch_ms() / 1000);
        }
        state.reload_library_cache();
        spawn_scan_thread(Arc::clone(&state), Some(app));
    }
    Ok(state.build_full_state())
}

#[tauri::command]
pub async fn open_files_dialog(
    app: AppHandle,
    state: State<'_, Arc<EclipseBackend>>,
) -> Result<FullStateDto, String> {
    let picked = tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .add_filter(
                "Audio Files",
                &[
                    "flac", "wav", "alac", "m4a", "mp3", "ogg", "opus", "aac", "aiff", "wv", "dsf",
                    "dff", "cue",
                ],
            )
            .pick_files()
    })
    .await
    .map_err(|e| e.to_string())?;

    if let Some(files) = picked {
        open_external_paths_and_scan(&state, &files, Some(&app));
    }
    Ok(state.build_full_state())
}

#[tauri::command]
pub fn remove_folder(
    app: AppHandle,
    state: State<'_, Arc<EclipseBackend>>,
    folder_path: String,
) -> FullStateDto {
    if let Ok(db) = state.db.lock() {
        let _ = db.remove_watched_folder(&folder_path);
    }
    state.reload_library_cache();
    spawn_scan_thread(Arc::clone(&state), Some(app));
    state.build_full_state()
}

#[tauri::command]
pub fn rescan_library(app: AppHandle, state: State<'_, Arc<EclipseBackend>>) -> FullStateDto {
    spawn_scan_thread(Arc::clone(&state), Some(app));
    state.build_full_state()
}

#[tauri::command]
pub fn set_equalizer(
    state: State<'_, Arc<EclipseBackend>>,
    mut settings: EqualizerSettings,
) -> FullStateDto {
    settings.band_gains_db = settings.normalized_band_gains();
    if let Ok(mut st) = state.state.lock() {
        st.prefs.equalizer = settings;
    }
    state.save_all_prefs();
    state.sync_dsp_for_active_track();
    state.build_full_state()
}

#[tauri::command]
pub fn apply_eq_preset(state: State<'_, Arc<EclipseBackend>>, preset_name: String) -> FullStateDto {
    if let Some(preset) = BUILT_IN_EQ_PRESETS
        .iter()
        .find(|p| p.name.eq_ignore_ascii_case(preset_name.trim()))
        && let Ok(mut st) = state.state.lock()
    {
        st.prefs.equalizer.enabled = true;
        st.prefs.equalizer.band_gains_db = preset.band_gains_db;
        st.prefs.equalizer.preamp_db = preset.preamp_db;
        st.prefs.equalizer.parametric_filters.clear();
        st.prefs.equalizer.active_preset_name = preset.name.to_owned();
    }
    state.save_all_prefs();
    state.sync_dsp_for_active_track();
    state.build_full_state()
}

#[tauri::command]
pub async fn import_autoeq_dialog(
    state: State<'_, Arc<EclipseBackend>>,
) -> Result<FullStateDto, String> {
    let picked = tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .add_filter("AutoEQ Profile", &["txt"])
            .pick_file()
    })
    .await
    .map_err(|e| e.to_string())?;

    if let Some(path) = picked {
        let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
        let fallback_name = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Imported AutoEQ");
        let parsed = parse_autoeq(&raw, fallback_name).ok_or_else(|| {
            "File is not a valid AutoEQ ParametricEQ or GraphicEQ export".to_owned()
        })?;

        if let Ok(mut st) = state.state.lock() {
            st.prefs.equalizer.enabled = true;
            st.prefs.equalizer.preamp_db = parsed.preamp_db;
            st.prefs.equalizer.band_gains_db = parsed.band_gains_db;
            st.prefs.equalizer.parametric_filters = parsed.parametric_filters;
            st.prefs.equalizer.active_preset_name = parsed.name.clone();
            st.status_banner = Some(format!("Imported AutoEQ profile: {}", parsed.name));
        }
        state.save_all_prefs();
        state.sync_dsp_for_active_track();
    }
    Ok(state.build_full_state())
}

#[tauri::command]
pub fn set_output_mode(
    state: State<'_, Arc<EclipseBackend>>,
    mode: AudioOutputMode,
) -> FullStateDto {
    if let Ok(mut st) = state.state.lock() {
        st.prefs.audio_output_mode = mode;
    }
    let _ = state.engine.set_output_mode(mode);
    state.save_all_prefs();
    state.sync_dsp_for_active_track();
    state.build_full_state()
}

#[tauri::command]
pub fn set_output_device(
    state: State<'_, Arc<EclipseBackend>>,
    device_id: Option<String>,
) -> Result<FullStateDto, String> {
    state.refresh_devices();
    state
        .engine
        .set_device(device_id.clone())
        .map_err(|err| err.to_string())?;

    if let Ok(mut st) = state.state.lock() {
        st.prefs.preferred_device_id = device_id.clone();
        let selected_name = device_id
            .as_ref()
            .and_then(|id| {
                st.devices
                    .iter()
                    .find(|d| &d.id == id)
                    .map(|d| d.name.clone())
            })
            .or_else(|| {
                st.devices
                    .iter()
                    .find(|d| d.is_default)
                    .map(|d| d.name.clone())
            });
        if let Some(name) = selected_name {
            let key = normalize_device_key(&name);
            if let Some(profile) = st
                .ui_prefs
                .device_eq_profiles
                .iter()
                .find(|p| p.device_key == key)
                .cloned()
            {
                st.prefs.equalizer = profile.equalizer;
                st.status_banner = Some(format!("Loaded Auto-EQ for {}", profile.device_name));
            }
        }
    }
    state.save_all_prefs();
    state.sync_dsp_for_active_track();
    Ok(state.build_full_state())
}

#[tauri::command]
pub fn save_device_eq(state: State<'_, Arc<EclipseBackend>>) -> FullStateDto {
    let telemetry = state.engine.telemetry();
    if let Some(ref dev) = telemetry.selected_device {
        let key = normalize_device_key(&dev.name);
        if let Ok(mut st) = state.state.lock() {
            let eq = st.prefs.equalizer.clone();
            if let Some(existing) = st
                .ui_prefs
                .device_eq_profiles
                .iter_mut()
                .find(|p| p.device_key == key)
            {
                existing.device_name = dev.name.clone();
                existing.equalizer = eq;
            } else {
                st.ui_prefs.device_eq_profiles.push(DeviceEqProfile {
                    device_key: key,
                    device_name: dev.name.clone(),
                    equalizer: eq,
                });
            }
            st.status_banner = Some(format!("Saved Auto-EQ profile for {}", dev.name));
        }
        state.save_all_prefs();
    }
    state.build_full_state()
}

#[tauri::command]
pub fn apply_device_eq(state: State<'_, Arc<EclipseBackend>>, device_key: String) -> FullStateDto {
    if let Ok(mut st) = state.state.lock()
        && let Some(profile) = st
            .ui_prefs
            .device_eq_profiles
            .iter()
            .find(|p| p.device_key == device_key)
            .cloned()
    {
        st.prefs.equalizer = profile.equalizer;
        st.status_banner = Some(format!("Applied EQ for {}", profile.device_name));
    }
    state.save_all_prefs();
    state.sync_dsp_for_active_track();
    state.build_full_state()
}

#[tauri::command]
pub fn delete_device_eq(state: State<'_, Arc<EclipseBackend>>, device_key: String) -> FullStateDto {
    if let Ok(mut st) = state.state.lock() {
        st.ui_prefs
            .device_eq_profiles
            .retain(|p| p.device_key != device_key);
    }
    state.save_all_prefs();
    state.build_full_state()
}

#[tauri::command]
pub fn save_track_tags_cmd(
    state: State<'_, Arc<EclipseBackend>>,
    payload: TagEditPayload,
) -> Result<FullStateDto, String> {
    let parsed_id = parse_track_id(&payload.track_id)?;
    let req = TagEditRequest {
        title: payload.title,
        artist: payload.artist,
        album: payload.album,
        album_artist: payload.album_artist,
        track_number: payload.track_number,
        disc_number: payload.disc_number,
        year: payload.year,
        genre: payload.genre,
        cover_art: CoverArtEdit::KeepExisting,
    };

    {
        let db = state
            .db
            .lock()
            .map_err(|_| "db mutex poisoned".to_owned())?;
        save_track_tags(
            &db,
            Some(&state.engine),
            TrackId(parsed_id),
            &req,
            Some(&state.storage_paths.artwork_cache_dir),
        )
        .map_err(|e| e.to_string())?;
    }

    state.reload_library_cache();
    if let Ok(mut st) = state.state.lock() {
        st.status_banner = Some("Tags saved cleanly via File-Lock Handover".to_owned());
    }
    Ok(state.build_full_state())
}

#[tauri::command]
pub fn set_ambient_glow(state: State<'_, Arc<EclipseBackend>>, enabled: bool) -> FullStateDto {
    if let Ok(mut st) = state.state.lock() {
        st.ui_prefs.ambient_glow_enabled = enabled;
    }
    state.save_all_prefs();
    state.build_full_state()
}

#[tauri::command]
pub fn set_discord_rpc(state: State<'_, Arc<EclipseBackend>>, enabled: bool) -> FullStateDto {
    let client_id = {
        let mut st = state.state.lock().expect("state mutex");
        st.prefs.discord_rpc_enabled = enabled;
        st.prefs.discord_client_id.clone()
    };
    state.discord.configure(enabled, client_id);
    state.save_all_prefs();
    state.build_full_state()
}

#[tauri::command]
pub fn update_settings(
    state: State<'_, Arc<EclipseBackend>>,
    patch: UpdateSettingsPayload,
) -> Result<FullStateDto, String> {
    if let Some(url) = patch.discord_large_image_url.as_deref() {
        validate_discord_image_url(url).map_err(str::to_owned)?;
    }
    if let Some(client_id) = patch.discord_client_id.as_deref() {
        validate_discord_client_id(client_id).map_err(str::to_owned)?;
    }

    let mut discord_cfg: Option<(bool, String)> = None;
    let mut startup_action: Option<(bool, bool)> = None;

    {
        let mut st = state
            .state
            .lock()
            .map_err(|_| "state lock poisoned".to_owned())?;

        if let Some(v) = patch.ambient_glow_enabled {
            st.ui_prefs.ambient_glow_enabled = v;
        }
        if let Some(hex) = patch.fallback_accent_hex
            && is_valid_hex_color(&hex)
        {
            st.ui_prefs.fallback_accent_hex = hex.trim().to_ascii_lowercase();
        }
        if let Some(view) = patch.default_start_view {
            st.ui_prefs.default_start_view = if view.eq_ignore_ascii_case("library") {
                "library".to_owned()
            } else {
                "home".to_owned()
            };
        }
        if let Some(v) = patch.show_right_panel {
            st.ui_prefs.show_right_panel = v;
        }
        if let Some(density) = patch.track_row_density {
            st.ui_prefs.track_row_density = if density.eq_ignore_ascii_case("compact") {
                "compact".to_owned()
            } else {
                "comfortable".to_owned()
            };
        }
        if let Some(v) = patch.remember_playback_position {
            st.ui_prefs.remember_playback_position = v;
            if !v {
                st.pending_resume_position_ms = None;
            }
        }
        if let Some(v) = patch.auto_rescan_on_launch {
            st.ui_prefs.auto_rescan_on_launch = v;
        }
        if let Some(sec) = patch.min_track_duration_sec {
            st.ui_prefs.min_track_duration_sec = sec.min(600);
        }
        if let Some(v) = patch.minimize_to_tray {
            st.prefs.minimize_to_tray = v;
        }
        if let Some(v) = patch.launch_minimized_to_tray {
            st.ui_prefs.launch_minimized_to_tray = v;
            if patch.launch_at_startup.is_none() && is_launch_at_startup_enabled() {
                startup_action = Some((true, v));
            }
        }
        if let Some(v) = patch.launch_at_startup {
            startup_action = Some((v, st.ui_prefs.launch_minimized_to_tray));
        }
        if let Some(v) = patch.discord_rpc_enabled {
            st.prefs.discord_rpc_enabled = v;
            discord_cfg = Some((v, st.prefs.discord_client_id.clone()));
        }
        if let Some(cid) = patch.discord_client_id {
            let trimmed = cid.trim().to_owned();
            st.prefs.discord_client_id = trimmed.clone();
            discord_cfg = Some((st.prefs.discord_rpc_enabled, trimmed));
        }
        if let Some(url) = patch.discord_large_image_url {
            st.ui_prefs.discord_large_image_url = url.trim().to_owned();
        }
        if let Some(v) = patch.discord_show_codec {
            st.ui_prefs.discord_show_codec = v;
        }
        if let Some(v) = patch.discord_cover_art_lookup_enabled {
            st.ui_prefs.discord_cover_art_lookup_enabled = v;
        }
        if let Some(v) = patch.stream_overlay_enabled {
            st.ui_prefs.stream_overlay_enabled = v;
        }
        if let Some(v) = patch.stream_overlay_hide_when_paused {
            st.ui_prefs.stream_overlay_hide_when_paused = v;
        }
        if let Some(hex) = patch.stream_overlay_accent_hex
            && (hex.trim().is_empty() || is_valid_hex_color(&hex))
        {
            st.ui_prefs.stream_overlay_accent_hex = hex.trim().to_ascii_lowercase();
        }
        if let Some(v) = patch.stream_overlay_new_songs_only {
            st.ui_prefs.stream_overlay_new_songs_only = v;
        }
        if let Some(seconds) = patch.stream_overlay_new_song_seconds {
            st.ui_prefs.stream_overlay_new_song_seconds = clamp_new_song_seconds(seconds);
        }
        if let Some(v) = patch.stream_overlay_show_next {
            st.ui_prefs.stream_overlay_show_next = v;
        }
        if let Some(v) = patch.stream_overlay_light_theme {
            st.ui_prefs.stream_overlay_light_theme = v;
        }
        if let Some(source) = patch.stream_overlay_panel_color {
            st.ui_prefs.stream_overlay_panel_color = normalize_panel_color(&source).to_owned();
        }
        if let Some(hex) = patch.stream_overlay_panel_hex
            && is_valid_hex_color(&hex)
        {
            st.ui_prefs.stream_overlay_panel_hex = hex.trim().to_ascii_lowercase();
        }
        if let Some(percent) = patch.stream_overlay_panel_opacity {
            st.ui_prefs.stream_overlay_panel_opacity = percent.min(100);
        }
        if let Some(v) = patch.stream_overlay_show_cover {
            st.ui_prefs.stream_overlay_show_cover = v;
        }
        if let Some(v) = patch.stream_overlay_show_progress {
            st.ui_prefs.stream_overlay_show_progress = v;
        }
    }

    if let Some(enabled) = patch.stream_overlay_enabled {
        state.overlay.sync(enabled);
    }

    if let Some((enabled, minimized)) = startup_action {
        set_launch_at_startup(enabled, minimized)?;
    }
    if let Some((enabled, client_id)) = discord_cfg {
        state.discord.configure(enabled, client_id);
    }

    state.save_all_prefs();
    Ok(state.build_full_state())
}

#[tauri::command]
pub fn add_excluded_folder(
    app: AppHandle,
    state: State<'_, Arc<EclipseBackend>>,
    rule: String,
) -> FullStateDto {
    let trimmed = rule.trim();
    let normalized = if trimmed.contains('\\') || trimmed.contains('/') {
        FolderFilterConfig::normalize_folder_path(trimmed)
    } else {
        trimmed.to_owned()
    };
    let mut added = false;
    if !normalized.is_empty()
        && let Ok(mut st) = state.state.lock()
        && !st
            .prefs
            .folder_filter
            .excluded_folders
            .iter()
            .any(|existing| existing.eq_ignore_ascii_case(&normalized))
    {
        st.prefs.folder_filter.excluded_folders.push(normalized);
        added = true;
    }
    if added {
        state.save_all_prefs();
        spawn_scan_thread(Arc::clone(&state), Some(app));
    }
    state.build_full_state()
}

#[tauri::command]
pub async fn pick_excluded_folder_dialog(
    app: AppHandle,
    state: State<'_, Arc<EclipseBackend>>,
) -> Result<FullStateDto, String> {
    let picked = tauri::async_runtime::spawn_blocking(|| rfd::FileDialog::new().pick_folder())
        .await
        .map_err(|e| e.to_string())?;

    if let Some(folder) = picked {
        let normalized = FolderFilterConfig::normalize_folder_path(&folder.to_string_lossy());
        let mut added = false;
        if !normalized.is_empty()
            && let Ok(mut st) = state.state.lock()
            && !st
                .prefs
                .folder_filter
                .excluded_folders
                .iter()
                .any(|existing| existing.eq_ignore_ascii_case(&normalized))
        {
            st.prefs.folder_filter.excluded_folders.push(normalized);
            added = true;
        }
        if added {
            state.save_all_prefs();
            spawn_scan_thread(Arc::clone(&state), Some(app));
        }
    }
    Ok(state.build_full_state())
}

#[tauri::command]
pub fn remove_excluded_folder(
    app: AppHandle,
    state: State<'_, Arc<EclipseBackend>>,
    rule: String,
) -> FullStateDto {
    let target = rule.trim();
    let mut removed = false;
    if let Ok(mut st) = state.state.lock() {
        let before = st.prefs.folder_filter.excluded_folders.len();
        st.prefs
            .folder_filter
            .excluded_folders
            .retain(|existing| !existing.eq_ignore_ascii_case(target));
        removed = st.prefs.folder_filter.excluded_folders.len() != before;
    }
    if removed {
        state.save_all_prefs();
        spawn_scan_thread(Arc::clone(&state), Some(app));
    }
    state.build_full_state()
}

#[tauri::command]
pub fn reset_excluded_folders(
    app: AppHandle,
    state: State<'_, Arc<EclipseBackend>>,
) -> FullStateDto {
    if let Ok(mut st) = state.state.lock() {
        st.prefs.folder_filter.excluded_folders = FolderFilterConfig::default().excluded_folders;
    }
    state.save_all_prefs();
    spawn_scan_thread(Arc::clone(&state), Some(app));
    state.build_full_state()
}

#[tauri::command]
pub fn open_data_folder(state: State<'_, Arc<EclipseBackend>>) -> Result<(), String> {
    std::process::Command::new("explorer.exe")
        .arg(&state.storage_paths.data_dir)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// Opens one of the overlay designs in the default browser.
#[tauri::command]
pub fn open_stream_overlay_preview(style: String) -> Result<(), String> {
    if !OVERLAY_DESIGNS.contains(&style.as_str()) {
        return Err(format!("Unknown overlay design: {style}"));
    }
    std::process::Command::new("explorer.exe")
        .arg(format!("http://127.0.0.1:{OVERLAY_PORT}/preview/{style}"))
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn clear_artwork_cache(
    app: AppHandle,
    state: State<'_, Arc<EclipseBackend>>,
) -> Result<FullStateDto, String> {
    let cache_dir = state.storage_paths.artwork_cache_dir.clone();
    let mut removed = 0usize;
    if let Ok(entries) = fs::read_dir(&cache_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() && fs::remove_file(&path).is_ok() {
                removed += 1;
            }
        }
    }

    let track_paths: Vec<String> = {
        let mut st = state
            .state
            .lock()
            .map_err(|_| "state lock poisoned".to_owned())?;
        st.artwork_cache_bytes = 0;
        st.artwork_cache_files = 0;
        st.status_banner = Some(format!(
            "Cleared {removed} cached covers — rebuilding artwork..."
        ));
        st.tracks.iter().map(|t| t.file_path.clone()).collect()
    };

    let backend_clone = Arc::clone(&state);
    let app_clone = app.clone();
    std::thread::Builder::new()
        .name("eclipse-art-rebuild".to_owned())
        .spawn(move || {
            let mut updated_tracks = Vec::new();
            for raw_path in track_paths {
                let p = Path::new(&raw_path);
                if p.is_file()
                    && let Ok(track) = scan_single_audio_file(p, Some(&cache_dir), None)
                {
                    updated_tracks.push(track);
                }
            }
            if !updated_tracks.is_empty()
                && let Ok(mut db) = backend_clone.db.lock()
            {
                let _ = db.upsert_tracks_batch(&updated_tracks);
            }
            backend_clone.reload_library_cache();
            if let Ok(mut st) = backend_clone.state.lock() {
                st.status_banner = Some("Artwork cache rebuilt cleanly".to_owned());
            }
            emit_state_if_open(&app_clone, &backend_clone);
        })
        .ok();

    Ok(state.build_full_state())
}

#[tauri::command]
pub fn clear_status_banner(state: State<'_, Arc<EclipseBackend>>) -> FullStateDto {
    if let Ok(mut st) = state.state.lock() {
        st.status_banner = None;
    }
    state.build_full_state()
}

#[tauri::command]
pub fn close_to_tray(app: AppHandle, state: State<'_, Arc<EclipseBackend>>) {
    crate::teardown_main_webview(&app, &state);
}

#[tauri::command]
pub fn quit_app(app: AppHandle, state: State<'_, Arc<EclipseBackend>>) {
    crate::quit_host_cleanly(&app, &state);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::stream_overlay::PanelColor;
    use lunaria_model::{AlbumId, EqualizerSettings};

    #[test]
    fn discord_activity_sync_skips_ticks_but_tracks_changes_seeks_and_reasserts() {
        let start = Instant::now();
        let mut sync = DiscordActivitySync::default();
        let mut snapshot = DiscordActivitySnapshot {
            has_track: true,
            is_playing: true,
            title: "Eclipse".to_owned(),
            artist: "Lunaria".to_owned(),
            large_image_url: "https://example.com/eclipse.gif".to_owned(),
            duration_ms: 180_000,
            ..DiscordActivitySnapshot::default()
        };

        assert!(sync.should_send(&snapshot, start));

        snapshot.position_ms = 100;
        assert!(!sync.should_send(&snapshot, start + Duration::from_millis(100)));

        snapshot.large_image_url = "https://example.com/updated.gif".to_owned();
        assert!(sync.should_send(&snapshot, start + Duration::from_millis(200)));

        snapshot.large_image_url = "https://cdn.example.org/user-rim.gif".to_owned();
        assert!(sync.should_send(&snapshot, start + Duration::from_millis(300)));

        snapshot.large_image_url = "https://example.com/updated.gif".to_owned();
        assert!(sync.should_send(&snapshot, start + Duration::from_millis(400)));

        snapshot.large_image_url.clear();
        assert!(sync.should_send(&snapshot, start + Duration::from_millis(500)));

        snapshot.position_ms = 10_200;
        assert!(sync.should_send(&snapshot, start + Duration::from_millis(600)));

        snapshot.position_ms = 40_200;
        assert!(sync.should_send(
            &snapshot,
            start + Duration::from_millis(600) + DISCORD_ACTIVITY_REASSERT_INTERVAL
        ));
    }

    fn write_test_wav(path: &Path) {
        let sample_rate: u32 = 44_100;
        let channels: u16 = 2;
        let bits_per_sample: u16 = 16;
        let num_frames: u32 = 8_820; // 200ms
        let data_size: u32 = num_frames * u32::from(channels) * u32::from(bits_per_sample / 8);
        let riff_size: u32 = 36 + data_size;

        let mut buf = Vec::with_capacity((8 + riff_size) as usize);
        buf.extend_from_slice(b"RIFF");
        buf.extend_from_slice(&riff_size.to_le_bytes());
        buf.extend_from_slice(b"WAVE");
        buf.extend_from_slice(b"fmt ");
        buf.extend_from_slice(&16u32.to_le_bytes());
        buf.extend_from_slice(&1u16.to_le_bytes());
        buf.extend_from_slice(&channels.to_le_bytes());
        buf.extend_from_slice(&sample_rate.to_le_bytes());
        let byte_rate = sample_rate * u32::from(channels) * u32::from(bits_per_sample / 8);
        buf.extend_from_slice(&byte_rate.to_le_bytes());
        let block_align = channels * (bits_per_sample / 8);
        buf.extend_from_slice(&block_align.to_le_bytes());
        buf.extend_from_slice(&bits_per_sample.to_le_bytes());
        buf.extend_from_slice(b"data");
        buf.extend_from_slice(&data_size.to_le_bytes());
        buf.resize((8 + riff_size) as usize, 0);
        fs::write(path, buf).expect("write test wav");
    }

    #[test]
    fn serializes_63_bit_ids_as_exact_json_strings_and_parses_losslessly() {
        let large_track_id = 5_224_493_610_678_442_100_i64;
        let large_album_id = 6_748_108_874_201_310_205_i64;
        let neg_cue_id = -98_765_432_101_234_567_i64;

        let track = Track {
            id: TrackId(large_track_id),
            file_path: "D:/Music/SOLO.m4a".to_owned(),
            title: "SOLO".to_owned(),
            artist: "JENNIE".to_owned(),
            album: "SOLO".to_owned(),
            album_artist: "JENNIE".to_owned(),
            album_id: AlbumId(large_album_id),
            duration_ms: 170_000,
            track_number: 1,
            disc_number: 1,
            year: 2018,
            genre: "Pop".to_owned(),
            folder_path: "D:/Music".to_owned(),
            file_name: "SOLO.m4a".to_owned(),
            mime_type: "audio/mp4".to_owned(),
            audio_spec: AudioSpec {
                codec: "AAC".to_owned(),
                bit_depth: 16,
                sample_rate_hz: 44_100,
                bitrate_kbps: 256,
                channel_count: 2,
                is_lossless: false,
            },
            artwork_uri: None,
            artwork_hash: None,
            seed_color_argb: None,
            file_size: 1_000,
            modified_ns: 0,
            is_favorite: false,
            date_added_seconds: 0,
            replay_gain_track_db: None,
            replay_gain_album_db: None,
            replay_gain_track_peak: None,
            replay_gain_album_peak: None,
            clip_start_ms: None,
            clip_end_ms: None,
            cue_source_path: None,
            play_count: 0,
            last_played_at_ms: 0,
            total_play_duration_ms: 0,
        };

        let dto = TrackDto::from(&track);
        let json = serde_json::to_string(&dto).expect("serialize TrackDto");
        assert!(
            json.contains("\"5224493610678442100\""),
            "json missing exact track id: {json}"
        );
        assert!(
            json.contains("\"6748108874201310205\""),
            "json missing exact album id: {json}"
        );

        assert_eq!(
            parse_track_id("5224493610678442100").unwrap(),
            large_track_id
        );
        assert_eq!(parse_track_id("-98765432101234567").unwrap(), neg_cue_id);
    }

    #[test]
    fn playback_engine_loads_and_plays_audio_cleanly() {
        if !enumerate_render_devices().is_ok_and(|devices| !devices.is_empty()) {
            return;
        }
        let dsp_store = Arc::new(DspConfigStore::new());
        dsp_store.update_all(EqualizerSettings::default(), false, None, None, None, None);
        let engine = PlaybackEngine::new(Arc::clone(&dsp_store)).expect("init PlaybackEngine");
        let _ = engine.set_volume(0.0);

        let wav_path =
            std::env::temp_dir().join(format!("lunaria_eclipse_test_{}.wav", std::process::id()));
        write_test_wav(&wav_path);

        let req = PlaybackRequest::from_path(&wav_path);
        engine.load_and_play(req).expect("load wav");

        let mut entered_playing = false;
        for _ in 0..30 {
            let tel = engine.telemetry();
            assert!(
                tel.error_message.is_none(),
                "unexpected error: {:?}",
                tel.error_message
            );
            if tel.status == PlaybackStatus::Playing {
                entered_playing = true;
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(15));
        }
        assert!(entered_playing, "WAV playback did not enter Playing status");

        let real_m4a = PathBuf::from("D:/Music/All Singles/01 SOLO.m4a");
        if real_m4a.is_file() {
            let m4a_req = PlaybackRequest {
                track_id: Some(TrackId(431_198_760_084_826)),
                ..PlaybackRequest::from_path(&real_m4a)
            };
            engine.load_and_play(m4a_req).expect("load real m4a");
            let mut m4a_playing = false;
            for _ in 0..40 {
                let tel = engine.telemetry();
                assert!(
                    tel.error_message.is_none(),
                    "m4a error: {:?}",
                    tel.error_message
                );
                if tel.status == PlaybackStatus::Playing {
                    m4a_playing = true;
                    break;
                }
                std::thread::sleep(std::time::Duration::from_millis(15));
            }
            assert!(
                m4a_playing,
                "real M4A playback did not enter Playing status"
            );
        }

        engine.shutdown();
        let _ = fs::remove_file(&wav_path);
    }

    #[test]
    fn eclipse_ui_prefs_deserializes_legacy_json_with_new_defaults() {
        let legacy = r#"{"ambient_glow_enabled": false, "device_eq_profiles": []}"#;
        let parsed: EclipseUiPrefs =
            serde_json::from_str(legacy).expect("deserialize legacy EclipseUiPrefs");
        assert!(!parsed.ambient_glow_enabled);
        assert_eq!(parsed.fallback_accent_hex, "#827c8c");
        assert_eq!(parsed.default_start_view, "home");
        assert!(parsed.show_right_panel);
        assert_eq!(parsed.track_row_density, "comfortable");
        assert!(parsed.remember_playback_position);
        assert!(!parsed.auto_rescan_on_launch);
        assert_eq!(parsed.min_track_duration_sec, 0);
        assert!(!parsed.launch_minimized_to_tray);
        assert!(parsed.discord_show_codec);
        assert!(parsed.discord_large_image_url.is_empty());
        assert!(
            !parsed.discord_cover_art_lookup_enabled,
            "cover lookup must stay off until the user enables it"
        );
        assert!(!parsed.stream_overlay_show_next);
        assert_eq!(
            parsed.saved_volume(),
            (1.0, false),
            "full volume until it is changed"
        );
        assert_eq!(
            parsed.overlay_options(),
            OverlayOptions::default(),
            "the overlay looks the same after an update"
        );
    }

    #[test]
    fn overlay_options_follow_the_saved_settings() {
        let options_for = |new_songs_only, seconds| {
            EclipseUiPrefs {
                stream_overlay_new_songs_only: new_songs_only,
                stream_overlay_new_song_seconds: seconds,
                stream_overlay_panel_opacity: 250,
                stream_overlay_light_theme: true,
                ..EclipseUiPrefs::default()
            }
            .overlay_options()
        };
        let options = options_for(true, 12);
        assert_eq!(options.new_song_duration, Some(Duration::from_secs(12)));
        assert_eq!(options.look.panel_opacity, 100);
        assert_eq!(options.look.panel, PanelColor::LIGHT);
        assert_eq!(
            options_for(true, 0).new_song_duration,
            Some(Duration::from_secs(3))
        );
        assert_eq!(options_for(false, 12).new_song_duration, None);
    }

    #[test]
    fn overlay_panel_follows_the_saved_color() {
        let prefs_with = |source: &str, hex: &str| EclipseUiPrefs {
            stream_overlay_panel_color: source.to_owned(),
            stream_overlay_panel_hex: hex.to_owned(),
            ..EclipseUiPrefs::default()
        };
        assert_eq!(
            prefs_with("custom", "#f5c518").overlay_options().look.panel,
            PanelColor {
                rgb: [0xF5, 0xC5, 0x18],
                is_light: true
            }
        );
        assert_eq!(
            prefs_with("cover", "#f5c518").overlay_options().look.panel,
            PanelColor::DARK,
            "nothing is playing, so there is no cover"
        );
        assert_eq!(
            EclipseUiPrefs::default().overlay_panel_source(),
            PanelSource::Theme
        );
        assert_eq!(normalize_panel_color(" Cover "), "cover");
        assert_eq!(normalize_panel_color("custom"), "custom");
        assert_eq!(normalize_panel_color("rainbow"), "theme");
    }

    fn runtime_with(ui_prefs: EclipseUiPrefs) -> AppRuntimeState {
        AppRuntimeState {
            tracks: Vec::new(),
            albums: Vec::new(),
            artists: Vec::new(),
            folders: Vec::new(),
            watched_folders: Vec::new(),
            queue_ids: Vec::new(),
            current_index: None,
            pending_resume_position_ms: None,
            shuffle_enabled: false,
            shuffle_order: Vec::new(),
            shuffle_cursor: 0,
            repeat_mode: RepeatMode::Off,
            logical_volume: 1.0,
            muted: false,
            pre_mute_volume: 1.0,
            prefs: UserPreferences::default(),
            ui_prefs,
            devices: Vec::new(),
            artwork_cache_bytes: 0,
            artwork_cache_files: 0,
            scanning: false,
            status_banner: None,
        }
    }

    /// Saves the volume the way the app does on exit, then starts a new session from the file.
    fn relaunch(st: &mut AppRuntimeState) -> AppRuntimeState {
        st.remember_volume();
        let json = serde_json::to_string(&st.ui_prefs).expect("serialize EclipseUiPrefs");
        let mut next = runtime_with(serde_json::from_str(&json).expect("deserialize"));
        next.restore_volume();
        next
    }

    #[test]
    fn volume_carries_over_to_the_next_launch() {
        let mut st = runtime_with(EclipseUiPrefs::default());
        st.restore_volume();
        assert_eq!((st.logical_volume, st.muted), (1.0, false), "first launch");

        st.logical_volume = 0.5;
        st.pre_mute_volume = 0.5;
        let next = relaunch(&mut st);
        assert_eq!(
            (next.logical_volume, next.muted, next.pre_mute_volume),
            (0.5, false, 0.5)
        );

        st.muted = true;
        st.logical_volume = 0.0;
        let next = relaunch(&mut st);
        assert_eq!(
            (next.logical_volume, next.muted, next.pre_mute_volume),
            (0.0, true, 0.5),
            "starts muted, and unmuting returns to 50%"
        );
    }

    #[test]
    fn damaged_saved_volume_falls_back_safely() {
        let saved = |volume, muted| {
            EclipseUiPrefs {
                volume,
                muted,
                ..EclipseUiPrefs::default()
            }
            .saved_volume()
        };
        assert_eq!(saved(f32::NAN, false), (1.0, false));
        assert_eq!(saved(4.0, false), (1.0, false));
        assert_eq!(saved(-1.0, false), (0.0, true));
        assert_eq!(saved(0.3, true), (0.3, true));
    }

    #[test]
    fn eclipse_ui_prefs_round_trip_custom_gif() {
        let url = "https://cdn.example.org/lunaria/animation.gif";
        let prefs = EclipseUiPrefs {
            discord_large_image_url: url.to_owned(),
            ..EclipseUiPrefs::default()
        };
        let serialized = serde_json::to_string(&prefs).expect("serialize EclipseUiPrefs");
        let parsed: EclipseUiPrefs =
            serde_json::from_str(&serialized).expect("deserialize EclipseUiPrefs");
        assert_eq!(parsed.discord_large_image_url, url);
        assert_eq!(
            validate_discord_image_url(&parsed.discord_large_image_url),
            Ok(())
        );

        let prefs_with_removed_key =
            format!(r#"{{"discord_large_image_url":"{url}","discord_prefer_album_cover":true}}"#);
        let parsed: EclipseUiPrefs = serde_json::from_str(&prefs_with_removed_key)
            .expect("prefs saved by cover lookup test builds still load");
        assert_eq!(parsed.discord_large_image_url, url);
    }

    #[test]
    fn legacy_rim_gif_preference_is_preserved_but_not_sent_or_shown_as_custom() {
        let prefs = EclipseUiPrefs {
            discord_large_image_url: LEGACY_ECLIPSE_RIM_GIF_URL.to_owned(),
            ..EclipseUiPrefs::default()
        };
        let serialized = serde_json::to_string(&prefs).expect("serialize EclipseUiPrefs");
        let parsed: EclipseUiPrefs =
            serde_json::from_str(&serialized).expect("deserialize EclipseUiPrefs");

        assert_eq!(parsed.discord_large_image_url, LEGACY_ECLIPSE_RIM_GIF_URL);
        assert!(saved_discord_image_url(&parsed.discord_large_image_url).is_empty());
        assert!(discord_image_url_for_settings(&parsed.discord_large_image_url).is_empty());
    }

    #[test]
    fn album_cover_overrides_manual_image_and_clear_returns_to_builtin_default() {
        let custom = "https://media1.tenor.com/m/abc/cat.gif";
        let album_cover = "https://covers.example.org/album.png";

        assert_eq!(select_discord_image_url(custom, None), custom);
        assert_eq!(
            select_discord_image_url(custom, Some(album_cover.to_owned())),
            album_cover
        );
        assert!(select_discord_image_url(" ", None).is_empty());

        let snapshot = DiscordActivitySnapshot {
            has_track: true,
            is_playing: true,
            large_image_url: select_discord_image_url(custom, Some(album_cover.to_owned())),
            ..DiscordActivitySnapshot::default()
        };
        let activity = lunaria_win::discord_rpc::build_set_activity_payload_for_app(
            42,
            "album-cover",
            &snapshot,
            1_700_000_030,
            ECLIPSE_DISCORD_RPC_DEFAULTS,
            ECLIPSE_DISCORD_RPC_DEFAULTS.client_id,
        );
        let encoded = lunaria_win::discord_rpc::encode_ipc_frame(1, &activity)
            .expect("encode fake Discord IPC frame");
        let (opcode, decoded, consumed) =
            lunaria_win::discord_rpc::decode_ipc_frame(&encoded).expect("decode fake IPC frame");

        assert_eq!(opcode, 1);
        assert_eq!(consumed, encoded.len());
        assert_eq!(
            decoded["args"]["activity"]["assets"]["large_image"],
            album_cover
        );
    }

    #[test]
    fn user_image_url_is_preserved_and_reaches_rpc_without_album_cover() {
        let custom = "https://media1.tenor.com/m/abc/cat.gif";
        let snapshot = DiscordActivitySnapshot {
            has_track: true,
            is_playing: true,
            large_image_url: select_discord_image_url(custom, None),
            ..DiscordActivitySnapshot::default()
        };
        let activity = lunaria_win::discord_rpc::build_set_activity_payload_for_app(
            42,
            "manual-image",
            &snapshot,
            1_700_000_030,
            ECLIPSE_DISCORD_RPC_DEFAULTS,
            ECLIPSE_DISCORD_RPC_DEFAULTS.client_id,
        );
        let encoded = lunaria_win::discord_rpc::encode_ipc_frame(1, &activity)
            .expect("encode fake Discord IPC frame");
        let (_, decoded, _) =
            lunaria_win::discord_rpc::decode_ipc_frame(&encoded).expect("decode fake IPC frame");

        assert_eq!(decoded["args"]["activity"]["assets"]["large_image"], custom);
    }

    #[test]
    fn discord_large_image_url_requires_public_direct_image_url() {
        assert!(is_valid_discord_large_image_url(""));
        assert!(is_valid_discord_large_image_url(
            "https://cdn.example.org/user-rim.gif"
        ));
        assert!(!is_valid_discord_large_image_url(
            "https://example.org/share/album"
        ));
        assert!(!is_valid_discord_large_image_url(
            "https://127.0.0.1/cover.gif"
        ));
        assert!(!is_valid_discord_large_image_url(
            "https://nas.local/cover.gif"
        ));
        assert!(!is_valid_discord_large_image_url(
            "http://example.com/image.gif"
        ));
        assert!(!is_valid_discord_large_image_url("https:///image.gif"));
    }

    #[test]
    fn measure_dir_stats_counts_regular_files_and_bytes() {
        let dir = std::env::temp_dir().join(format!("lunaria_cache_stats_{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("create temp dir");
        fs::write(dir.join("a.bin"), [1u8; 120]).expect("write a.bin");
        fs::write(dir.join("b.bin"), [2u8; 80]).expect("write b.bin");
        fs::create_dir_all(dir.join("subdir")).expect("create subdir");

        let (bytes, count) = measure_dir_stats(&dir);
        assert_eq!(bytes, 200);
        assert_eq!(count, 2);

        let _ = fs::remove_dir_all(&dir);
    }
}
