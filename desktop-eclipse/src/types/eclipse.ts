export type RepeatMode = "Off" | "All" | "One";

export type StartView = "home" | "library";

export type TrackRowDensity = "comfortable" | "compact";
export type StreamOverlayStyle = "card" | "vinyl" | "bar" | "lyrics";
export type StreamOverlayPanelColor = "theme" | "cover" | "custom";

export type AudioOutputMode = "DspFloat32" | "PuristDirectBitPerfect";

export type AudioOutputCategory =
  | "UsbDac"
  | "BluetoothA2dp"
  | "Wired"
  | "Speaker"
  | "Other";

export type ReplayGainMode = "Off" | "Track" | "Album";

export interface AudioSpec {
  codec: string;
  bit_depth: number;
  sample_rate_hz: number;
  bitrate_kbps: number;
  channel_count: number;
  is_lossless: boolean;
}

export interface Track {
  id: string;
  file_path: string;
  title: string;
  artist: string;
  album: string;
  album_artist: string;
  album_id: string;
  duration_ms: number;
  track_number: number;
  disc_number: number;
  year: number;
  genre: string;
  folder_path: string;
  file_name: string;
  mime_type: string;
  audio_spec: AudioSpec;
  artwork_uri: string | null;
  artwork_hash: string | null;
  seed_color_argb: number | null;
  file_size: number;
  modified_ns: number;
  is_favorite: boolean;
  date_added_seconds: number;
  replay_gain_track_db: number | null;
  replay_gain_album_db: number | null;
  replay_gain_track_peak: number | null;
  replay_gain_album_peak: number | null;
  clip_start_ms: number | null;
  clip_end_ms: number | null;
  cue_source_path: string | null;
  play_count: number;
  last_played_at_ms: number;
  total_play_duration_ms: number;
}

export interface AlbumSummary {
  id: string;
  title: string;
  artist: string;
  year: number;
  track_count: number;
  artwork_uri: string | null;
  artwork_hash?: string | null;
  has_hi_res: boolean;
}

export interface ArtistSummary {
  name: string;
  album_count: number;
  track_count: number;
  artwork_uri: string | null;
  artwork_hash?: string | null;
}

export interface FolderSummary {
  path: string;
  display_name: string;
  track_count: number;
  total_duration_ms: number;
}

export interface AudioDeviceInfo {
  id: string;
  name: string;
  is_default: boolean;
  category: AudioOutputCategory;
  default_sample_rate_hz: number;
  default_bit_depth: number;
  default_channels: number;
}

export interface AudioSignalPath {
  source_format_label: string;
  decoder_name: string;
  processing_chain: string[];
  output_device_name: string;
  output_sample_rate_hz: number;
  output_bit_depth: number;
  is_direct_playback_active: boolean;
  is_bit_perfect_active: boolean;
  output_mode: AudioOutputMode;
  output_category: AudioOutputCategory;
  output_encoding_label: string;
}

export interface ParametricFilter {
  frequency_hz: number;
  gain_db: number;
  q_factor: number;
  filter_type: "Peaking" | "LowShelf" | "HighShelf";
  enabled: boolean;
}

export interface EqualizerSettings {
  enabled: boolean;
  preamp_db: number;
  band_gains_db: number[];
  parametric_filters: ParametricFilter[];
  active_preset_name: string;
  replay_gain_mode: ReplayGainMode;
  replay_gain_preamp_db: number;
  channel_balance: number;
  mono_audio: boolean;
  crossfade_duration_sec: number;
}

export interface EqPresetDto {
  name: string;
  band_gains_db: number[];
  preamp_db: number;
}

export interface DeviceEqProfile {
  device_key: string;
  device_name: string;
  equalizer: EqualizerSettings;
}

export interface EclipsePalette {
  ambient_primary: string;
  ambient_secondary: string;
  accent: string;
  accent_fill: string;
}

export interface SmartPlaylistCard {
  id: string;
  title: string;
  subtitle: string;
  track_count: number;
  track_ids: string[];
}

export interface PlaybackSnapshotDto {
  status: string;
  is_playing: boolean;
  position_ms: number;
  duration_ms: number;
  volume: number;
  muted: boolean;
  speed: number;
  output_mode: AudioOutputMode;
  selected_device: AudioDeviceInfo | null;
  signal_path: AudioSignalPath;
  xrun_count: number;
  error_message: string | null;
}

export interface HostTelemetryDto {
  host_memory_mb: number;
  webview_pid: number;
  is_portable: boolean;
  data_dir: string;
  db_path: string;
  artwork_cache_mb: number;
  artwork_cache_files: number;
  app_version: string;
  discord_rpc_enabled: boolean;
  discord_status_label: string;
  discord_cover_art_status: string;
  stream_overlay_status: string;
  stream_overlay_port: number;
}

export interface SettingsDto {
  ambient_glow_enabled: boolean;
  fallback_accent_hex: string;
  default_start_view: StartView;
  show_right_panel: boolean;
  track_row_density: TrackRowDensity;
  remember_playback_position: boolean;
  auto_rescan_on_launch: boolean;
  min_track_duration_sec: number;
  minimize_to_tray: boolean;
  launch_at_startup: boolean;
  launch_minimized_to_tray: boolean;
  discord_rpc_enabled: boolean;
  discord_client_id: string;
  discord_large_image_url: string;
  discord_show_codec: boolean;
  discord_cover_art_lookup_enabled: boolean;
  stream_overlay_enabled: boolean;
  stream_overlay_hide_when_paused: boolean;
  stream_overlay_accent_hex: string;
  stream_overlay_new_songs_only: boolean;
  stream_overlay_new_song_seconds: number;
  stream_overlay_show_next: boolean;
  stream_overlay_light_theme: boolean;
  stream_overlay_panel_color: StreamOverlayPanelColor;
  stream_overlay_panel_hex: string;
  stream_overlay_panel_opacity: number;
  stream_overlay_show_cover: boolean;
  stream_overlay_show_progress: boolean;
  excluded_folders: string[];
}

export interface UpdateSettingsPayload {
  ambient_glow_enabled?: boolean;
  fallback_accent_hex?: string;
  default_start_view?: StartView;
  show_right_panel?: boolean;
  track_row_density?: TrackRowDensity;
  remember_playback_position?: boolean;
  auto_rescan_on_launch?: boolean;
  min_track_duration_sec?: number;
  minimize_to_tray?: boolean;
  launch_at_startup?: boolean;
  launch_minimized_to_tray?: boolean;
  discord_rpc_enabled?: boolean;
  discord_client_id?: string;
  discord_large_image_url?: string;
  discord_show_codec?: boolean;
  discord_cover_art_lookup_enabled?: boolean;
  stream_overlay_enabled?: boolean;
  stream_overlay_hide_when_paused?: boolean;
  stream_overlay_accent_hex?: string;
  stream_overlay_new_songs_only?: boolean;
  stream_overlay_new_song_seconds?: number;
  stream_overlay_show_next?: boolean;
  stream_overlay_light_theme?: boolean;
  stream_overlay_panel_color?: StreamOverlayPanelColor;
  stream_overlay_panel_hex?: string;
  stream_overlay_panel_opacity?: number;
  stream_overlay_show_cover?: boolean;
  stream_overlay_show_progress?: boolean;
}

export interface LyricWordDto {
  start_ms: number;
  end_ms: number | null;
  text: string;
}

export interface LyricLineDto {
  timestamp_ms: number;
  text: string;
  words?: LyricWordDto[];
  voice?: string | null;
  is_background?: boolean;
}

export interface FullStateDto {
  tracks: Track[];
  albums: AlbumSummary[];
  artists: ArtistSummary[];
  folders: FolderSummary[];
  watched_folders: string[];
  smart_playlists: SmartPlaylistCard[];
  queue_ids: string[];
  current_index: number | null;
  current_track: Track | null;
  shuffle_enabled: boolean;
  repeat_mode: RepeatMode;
  playback: PlaybackSnapshotDto;
  equalizer: EqualizerSettings;
  eq_presets: EqPresetDto[];
  bode_curve: [number, number][];
  devices: AudioDeviceInfo[];
  preferred_device_id: string | null;
  device_eq_profiles: DeviceEqProfile[];
  palette: EclipsePalette;
  ambient_glow_enabled: boolean;
  settings: SettingsDto;
  scanning: boolean;
  status_banner: string | null;
  host: HostTelemetryDto;
}

export interface PlaybackTickDto {
  is_playing: boolean;
  position_ms: number;
  duration_ms: number;
  status: string;
  current_track_id: string | null;
  host_memory_mb: number;
  webview_pid: number;
  discord_status_label: string;
  discord_cover_art_status: string;
  stream_overlay_status: string;
}

export interface TagEditPayload {
  track_id: string;
  title: string;
  artist: string;
  album: string;
  album_artist: string;
  track_number: number | null;
  disc_number: number | null;
  year: number | null;
  genre: string;
}
