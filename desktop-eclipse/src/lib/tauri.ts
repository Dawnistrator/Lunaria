import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type {
  AudioOutputMode,
  EqualizerSettings,
  FullStateDto,
  LyricLineDto,
  PlaybackTickDto,
  StreamOverlayStyle,
  TagEditPayload,
  Track,
  UpdateSettingsPayload,
} from "@/types/eclipse";

export const api = {
  getFullState: () => invoke<FullStateDto>("get_full_state"),
  getLyrics: (trackId: string) => invoke<LyricLineDto[]>("get_lyrics", { trackId }),
  searchTracks: (query: string, filters: string[]) =>
    invoke<Track[]>("search_tracks", { query, filters }),

  playTrack: (trackId: string) => invoke<FullStateDto>("play_track", { trackId }),
  playTrackList: (trackIds: string[], startIndex: number) =>
    invoke<FullStateDto>("play_track_list", { trackIds, startIndex }),
  togglePlay: () => invoke<FullStateDto>("toggle_play"),
  nextTrack: () => invoke<FullStateDto>("next_track"),
  prevTrack: () => invoke<FullStateDto>("prev_track"),
  seekMs: (positionMs: number) => invoke<FullStateDto>("seek_ms", { positionMs }),
  /** `save` writes the volume to disk, so the next launch starts at it. */
  setVolume: (volume: number, save = false) => invoke<void>("set_volume", { volume, save }),
  toggleMute: () => invoke<FullStateDto>("toggle_mute"),
  setSpeed: (speed: number) => invoke<FullStateDto>("set_speed", { speed }),
  toggleShuffle: () => invoke<FullStateDto>("toggle_shuffle"),
  cycleRepeat: () => invoke<FullStateDto>("cycle_repeat"),
  toggleFavorite: (trackId: string) =>
    invoke<FullStateDto>("toggle_favorite", { trackId }),

  removeFromQueue: (index: number) =>
    invoke<FullStateDto>("remove_from_queue", { index }),
  clearQueue: () => invoke<FullStateDto>("clear_queue"),

  addFolderDialog: () => invoke<FullStateDto>("add_folder_dialog"),
  openFilesDialog: () => invoke<FullStateDto>("open_files_dialog"),
  removeFolder: (folderPath: string) =>
    invoke<FullStateDto>("remove_folder", { folderPath }),
  rescanLibrary: () => invoke<FullStateDto>("rescan_library"),

  setEqualizer: (settings: EqualizerSettings) =>
    invoke<FullStateDto>("set_equalizer", { settings }),
  applyEqPreset: (presetName: string) =>
    invoke<FullStateDto>("apply_eq_preset", { presetName }),
  importAutoeqDialog: () => invoke<FullStateDto>("import_autoeq_dialog"),
  setOutputMode: (mode: AudioOutputMode) =>
    invoke<FullStateDto>("set_output_mode", { mode }),
  setOutputDevice: (deviceId: string | null) =>
    invoke<FullStateDto>("set_output_device", { deviceId }),
  saveDeviceEq: () => invoke<FullStateDto>("save_device_eq"),
  applyDeviceEq: (deviceKey: string) =>
    invoke<FullStateDto>("apply_device_eq", { deviceKey }),
  deleteDeviceEq: (deviceKey: string) =>
    invoke<FullStateDto>("delete_device_eq", { deviceKey }),

  saveTrackTags: (payload: TagEditPayload) =>
    invoke<FullStateDto>("save_track_tags_cmd", { payload }),

  setAmbientGlow: (enabled: boolean) =>
    invoke<FullStateDto>("set_ambient_glow", { enabled }),
  setDiscordRpc: (enabled: boolean) =>
    invoke<FullStateDto>("set_discord_rpc", { enabled }),
  updateSettings: (patch: UpdateSettingsPayload) =>
    invoke<FullStateDto>("update_settings", { patch }),
  addExcludedFolder: (rule: string) =>
    invoke<FullStateDto>("add_excluded_folder", { rule }),
  pickExcludedFolderDialog: () =>
    invoke<FullStateDto>("pick_excluded_folder_dialog"),
  removeExcludedFolder: (rule: string) =>
    invoke<FullStateDto>("remove_excluded_folder", { rule }),
  resetExcludedFolders: () =>
    invoke<FullStateDto>("reset_excluded_folders"),
  openDataFolder: () => invoke<void>("open_data_folder"),
  openStreamOverlayPreview: (style: StreamOverlayStyle) =>
    invoke<void>("open_stream_overlay_preview", { style }),
  clearArtworkCache: () =>
    invoke<FullStateDto>("clear_artwork_cache"),
  clearStatusBanner: () =>
    invoke<FullStateDto>("clear_status_banner"),

  closeToTray: () => invoke<void>("close_to_tray"),
  quitApp: () => invoke<void>("quit_app"),
};

export const winControls = {
  minimize: () => getCurrentWindow().minimize(),
  toggleMaximize: () => getCurrentWindow().toggleMaximize(),
  isMaximized: () => getCurrentWindow().isMaximized(),
  startDragging: () => getCurrentWindow().startDragging(),
};

export function onFullState(cb: (s: FullStateDto) => void): Promise<UnlistenFn> {
  return listen<FullStateDto>("eclipse://state", (e) => cb(e.payload));
}

export function onTick(cb: (t: PlaybackTickDto) => void): Promise<UnlistenFn> {
  return listen<PlaybackTickDto>("eclipse://tick", (e) => cb(e.payload));
}
