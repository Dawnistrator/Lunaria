import { useEffect, useState, type ReactNode } from "react";
import {
  Check,
  Database,
  ExternalLink,
  Filter,
  FolderOpen,
  FolderPlus,
  Keyboard,
  MessageSquare,
  Monitor,
  Palette,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Speaker,
  Trash2,
  X,
} from "lucide-react";
import { OutputDeviceSelect } from "@/components/OutputDeviceSelect";
import { StreamOverlaySettings } from "@/components/StreamOverlaySettings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import type {
  AudioDeviceInfo,
  AudioOutputMode,
  EqualizerSettings,
  HostTelemetryDto,
  ReplayGainMode,
  SettingsDto,
  StartView,
  StreamOverlayStyle,
  TrackRowDensity,
  UpdateSettingsPayload,
} from "@/types/eclipse";

const LUNARIA_ECLIPSE_GIF_URL =
  "https://raw.githubusercontent.com/Dawnistrator/lunaria-eclipse-assets/main/lunaria_eclipse_rim_transparent.gif";

interface SettingsViewProps {
  settings: SettingsDto;
  host: HostTelemetryDto;
  devices: AudioDeviceInfo[];
  preferredDeviceId: string | null;
  outputMode: AudioOutputMode;
  equalizer: EqualizerSettings;
  isUpdatingAudioOutput: boolean;
  hiddenShortTracksCount: number;
  scanning: boolean;
  onOutputDeviceChange: (deviceId: string | null) => void;
  onRefreshOutputDevices: () => void;
  onSetOutputMode: (mode: AudioOutputMode) => void;
  onUpdateEqualizer: (next: EqualizerSettings) => void;
  onOpenEqualizer: () => void;
  onUpdateSettings: (patch: UpdateSettingsPayload) => void;
  onAddExcludedFolder: (rule: string) => void;
  onPickExcludedFolder: () => void;
  onRemoveExcludedFolder: (rule: string) => void;
  onResetExcludedFolders: () => void;
  onOpenDataFolder: () => void;
  onPreviewStreamOverlay: (style: StreamOverlayStyle) => void;
  onClearArtworkCache: () => void;
  onQuitApp: () => void;
}

const ACCENT_PRESETS = [
  { name: "Obsidian Silver", hex: "#827c8c" },
  { name: "Moonlit Violet", hex: "#9b87f5" },
  { name: "Warm Amber", hex: "#d9a05b" },
  { name: "Ocean Teal", hex: "#52b6a8" },
  { name: "Soft Rose", hex: "#d97a96" },
  { name: "Sky Cobalt", hex: "#6a9be8" },
] as const;

const REPLAY_MODES: { value: ReplayGainMode; label: string }[] = [
  { value: "Off", label: "Off" },
  { value: "Track", label: "Track" },
  { value: "Album", label: "Album" },
];

const DURATION_FILTERS: { value: number; label: string }[] = [
  { value: 0, label: "Off" },
  { value: 5, label: "5s" },
  { value: 10, label: "10s" },
  { value: 30, label: "30s" },
  { value: 60, label: "60s" },
];

const SHORTCUTS: { keys: string[]; action: string }[] = [
  { keys: ["Space"], action: "Play or pause playback" },
  { keys: ["Left", "Right"], action: "Seek backward or forward 5 seconds" },
  { keys: ["Ctrl", "K"], action: "Focus library search" },
  { keys: ["Ctrl", "O"], action: "Open audio files" },
  { keys: ["Ctrl", "E"], action: "Open Equalizer & DSP" },
  { keys: ["M"], action: "Mute or unmute volume" },
  { keys: ["Esc"], action: "Close fullscreen Now Playing" },
];

function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-2 px-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-faint)]">
      {children}
    </h2>
  );
}

function SettingRow({
  icon,
  title,
  description,
  children,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        {icon && <span className="mt-0.5 shrink-0 text-[var(--accent)]">{icon}</span>}
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-[var(--text-primary)]">{title}</div>
          <div className="mt-0.5 text-xs text-[var(--text-muted)]">{description}</div>
        </div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function SegmentedGroup<T extends string | number>({
  ariaLabel,
  value,
  options,
  onChange,
}: {
  ariaLabel: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (next: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--line)] bg-black/30 p-0.5"
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "h-7 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer",
              active
                ? "bg-[var(--active-surface)] text-[var(--accent)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function SettingsView({
  settings,
  host,
  devices,
  preferredDeviceId,
  outputMode,
  equalizer,
  isUpdatingAudioOutput,
  hiddenShortTracksCount,
  scanning,
  onOutputDeviceChange,
  onRefreshOutputDevices,
  onSetOutputMode,
  onUpdateEqualizer,
  onOpenEqualizer,
  onUpdateSettings,
  onAddExcludedFolder,
  onPickExcludedFolder,
  onRemoveExcludedFolder,
  onResetExcludedFolders,
  onOpenDataFolder,
  onPreviewStreamOverlay,
  onClearArtworkCache,
  onQuitApp,
}: SettingsViewProps) {
  const [excludeInput, setExcludeInput] = useState("");
  const [clientIdInput, setClientIdInput] = useState(settings.discord_client_id);
  const [largeImageUrlInput, setLargeImageUrlInput] = useState(
    settings.discord_large_image_url,
  );

  useEffect(() => {
    setClientIdInput(settings.discord_client_id);
  }, [settings.discord_client_id]);

  useEffect(() => {
    setLargeImageUrlInput(settings.discord_large_image_url);
  }, [settings.discord_large_image_url]);

  const activePresetName =
    ACCENT_PRESETS.find(
      (p) => p.hex.toLowerCase() === settings.fallback_accent_hex.toLowerCase(),
    )?.name ?? settings.fallback_accent_hex;

  const clientIdDirty = clientIdInput.trim() !== settings.discord_client_id;
  const clientIdIsValid = (() => {
    const value = clientIdInput.trim();
    return !value || (/^[0-9]{1,20}$/.test(value) && /[1-9]/.test(value));
  })();
  const largeImageUrlDirty =
    largeImageUrlInput.trim() !== settings.discord_large_image_url;
  const hasSignedDiscordAttachmentUrl = (() => {
    try {
      const url = new URL(largeImageUrlInput.trim());
      const queryKeys = new Set(
        Array.from(url.searchParams.keys(), (key) => key.toLowerCase()),
      );
      const pathIsImage = [".gif", ".png", ".jpg", ".jpeg", ".webp"]
        .some((extension) => url.pathname.toLowerCase().endsWith(extension));
      return (
        url.protocol === "https:" &&
        url.hostname.toLowerCase() === "cdn.discordapp.com" &&
        !url.username &&
        !url.password &&
        (!url.port || url.port === "443") &&
        !url.hash &&
        url.pathname.toLowerCase().startsWith("/attachments/") &&
        pathIsImage &&
        ["ex", "is", "hm"].every((key) => queryKeys.has(key))
      );
    } catch {
      return false;
    }
  })();
  const largeImageUrlError = (() => {
    const value = largeImageUrlInput.trim();
    if (!value) return "";
    try {
      const url = new URL(value);
      const hostname = url.hostname.toLowerCase();
      const blockedSuffixes = [
        ".localhost", ".local", ".lan", ".internal", ".home", ".home.arpa",
        ".test", ".example", ".invalid", ".onion",
      ];
      const pathIsImage = [".gif", ".png", ".jpg", ".jpeg", ".webp"]
        .some((extension) => url.pathname.toLowerCase().endsWith(extension));
      const hostIsSharePage = hostname === "github.com"
        || hostname.endsWith(".github.com")
        || hostname === "dropbox.com"
        || hostname.endsWith(".dropbox.com")
        || ["drive.google.com", "docs.google.com", "photos.google.com"]
          .includes(hostname)
        || /(^|\.)imgur\.com$/.test(hostname) && hostname !== "i.imgur.com"
        || /(^|\.)(giphy|tenor)\.com$/.test(hostname)
          && !/^(i|c|media\d*)\.(giphy|tenor)\.com$/.test(hostname)
        || url.pathname.split("/").some((part) =>
          ["share", "shared", "view", "viewer", "embed", "blob", "album", "albums"]
            .includes(part.toLowerCase()),
        );
      const hostIsPublic = hostname.includes(".")
        && !hostname.includes(":")
        && !/^\d+(\.\d+){3}$/.test(hostname)
        && !blockedSuffixes.some((suffix) => hostname === suffix.slice(1) || hostname.endsWith(suffix))
        && /\.(?:[a-z]{2,}|xn--[a-z0-9-]+)$/.test(hostname);
      if (url.protocol !== "https:") return "Use an HTTPS image URL.";
      if (!hostIsPublic || url.username || url.password || (url.port && url.port !== "443")) {
        return "Use a public hostname without sign-in credentials or an IP address.";
      }
      if (hostIsSharePage) return "Use the image host's direct URL; share and preview pages are not supported.";
      if (url.hash) return "Remove the fragment from the image URL.";
      if (!pathIsImage) {
        return "Use a direct image URL ending in .gif, .png, .jpg, .jpeg, or .webp. Share pages are not supported.";
      }
      return "";
    } catch {
      return "Enter a complete public HTTPS image URL.";
    }
  })();
  const largeImageUrlIsValid = !largeImageUrlError;

  const submitExcludedRule = () => {
    const trimmed = excludeInput.trim();
    if (!trimmed) return;
    onAddExcludedFolder(trimmed);
    setExcludeInput("");
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 pt-5 pb-8">
      <div>
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.03em] text-[var(--text-primary)]">
          Settings
        </h1>
        <p className="mt-1 text-[13px] text-[var(--text-muted)]">
          Configure WASAPI output, appearance, tray lifecycle, library filters, and local integrations.
        </p>
      </div>

      {/* 1. Audio & Playback */}
      <section aria-label="Audio and Playback">
        <SectionHeading>Audio &amp; Playback</SectionHeading>
        <div className="glass-card divide-y divide-[var(--line)] rounded-xl">
          <div className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
                <Speaker className="size-4 text-[var(--accent)]" aria-hidden="true" />
                WASAPI Output Endpoints
              </div>
              <Button
                type="button"
                size="sm"
                disabled={isUpdatingAudioOutput}
                onClick={onRefreshOutputDevices}
              >
                <RefreshCw className={cn("size-3.5", isUpdatingAudioOutput && "animate-spin")} />
                Refresh devices
              </Button>
            </div>

            <OutputDeviceSelect
              devices={devices}
              preferredDeviceId={preferredDeviceId}
              disabled={isUpdatingAudioOutput}
              onChange={onOutputDeviceChange}
            />

            <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onSetOutputMode("DspFloat32")}
                aria-pressed={outputMode === "DspFloat32"}
                className={cn(
                  "rounded-xl border p-3 text-left transition-colors cursor-pointer",
                  outputMode === "DspFloat32"
                    ? "border-[var(--accent)]/60 bg-[var(--accent-fill)]/45 text-[var(--text-primary)]"
                    : "border-[var(--line)] bg-black/25 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]",
                )}
              >
                <div className="text-xs font-semibold">DSP 32-bit Float</div>
                <div className="mt-0.5 text-[11px] opacity-80">
                  Shared WASAPI · Full 64-bit EQ, ReplayGain &amp; Speed
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSetOutputMode("PuristDirectBitPerfect")}
                aria-pressed={outputMode === "PuristDirectBitPerfect"}
                className={cn(
                  "rounded-xl border p-3 text-left transition-colors cursor-pointer",
                  outputMode === "PuristDirectBitPerfect"
                    ? "border-[var(--accent)]/60 bg-[var(--accent-fill)]/45 text-[var(--text-primary)]"
                    : "border-[var(--line)] bg-black/25 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]",
                )}
              >
                <div className="text-xs font-semibold">Purist Bit-Perfect</div>
                <div className="mt-0.5 text-[11px] opacity-80">
                  Exclusive WASAPI · Bypasses Windows mixer &amp; DSP
                </div>
              </button>
            </div>
          </div>

          <SettingRow
            icon={<Sliders className="size-4" />}
            title="ReplayGain & Crossfade"
            description="Quick volume leveling and smooth track transitions."
          >
            <div className="flex flex-wrap items-center gap-3">
              <SegmentedGroup
                ariaLabel="ReplayGain mode"
                value={equalizer.replay_gain_mode}
                options={REPLAY_MODES}
                onChange={(mode) =>
                  onUpdateEqualizer({ ...equalizer, replay_gain_mode: mode })
                }
              />
              <div className="flex items-center gap-2">
                <span className="mono-tabular w-12 text-right text-[11px] text-[var(--text-muted)]">
                  {equalizer.crossfade_duration_sec}s fade
                </span>
                <div className="w-28">
                  <Slider
                    aria-label="Crossfade duration"
                    min={0}
                    max={12}
                    step={1}
                    value={[equalizer.crossfade_duration_sec]}
                    onValueChange={([v]) =>
                      onUpdateEqualizer({
                        ...equalizer,
                        crossfade_duration_sec: Math.round(v ?? 0),
                      })
                    }
                  />
                </div>
              </div>
              <Button type="button" variant="glass" size="sm" onClick={onOpenEqualizer}>
                Open Equalizer &amp; DSP
              </Button>
            </div>
          </SettingRow>

          <SettingRow
            title="Remember playback position on startup"
            description="Restore your last queue, active track, and timestamp when launching Lunaria Eclipse."
          >
            <Switch
              aria-label="Remember playback position on startup"
              checked={settings.remember_playback_position}
              onCheckedChange={(v) =>
                onUpdateSettings({ remember_playback_position: v })
              }
            />
          </SettingRow>
        </div>
      </section>

      {/* 2. Appearance & Interface */}
      <section aria-label="Appearance and Interface">
        <SectionHeading>Appearance &amp; Interface</SectionHeading>
        <div className="glass-card divide-y divide-[var(--line)] rounded-xl">
          <SettingRow
            icon={<Sparkles className="size-4" />}
            title="Dynamic Album Ambient Glow"
            description="Tint the upper background and interface accents from the playing track cover."
          >
            <Switch
              aria-label="Dynamic Album Ambient Glow"
              checked={settings.ambient_glow_enabled}
              onCheckedChange={(v) => onUpdateSettings({ ambient_glow_enabled: v })}
            />
          </SettingRow>

          <SettingRow
            icon={<Palette className="size-4" />}
            title="Fallback Accent Color"
            description={`Used when Ambient Glow is off or a track has no cover (${activePresetName}).`}
          >
            <div className="flex items-center gap-2" role="group" aria-label="Fallback accent presets">
              {ACCENT_PRESETS.map((preset) => {
                const selected =
                  preset.hex.toLowerCase() === settings.fallback_accent_hex.toLowerCase();
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    title={preset.name}
                    aria-label={`Accent ${preset.name}`}
                    aria-pressed={selected}
                    onClick={() => onUpdateSettings({ fallback_accent_hex: preset.hex })}
                    style={{ backgroundColor: preset.hex }}
                    className={cn(
                      "grid size-7 place-items-center rounded-full border transition-transform hover:scale-105 cursor-pointer",
                      selected
                        ? "border-white ring-2 ring-white/40 ring-offset-2 ring-offset-[var(--card-bg)]"
                        : "border-white/20 opacity-85 hover:opacity-100",
                    )}
                  >
                    {selected && <Check className="size-3.5 text-[#0c0a0e]" strokeWidth={2.75} />}
                  </button>
                );
              })}
            </div>
          </SettingRow>

          <SettingRow
            title="Default start view"
            description="Choose which page opens first when launching a new window."
          >
            <SegmentedGroup<StartView>
              ariaLabel="Default start view"
              value={settings.default_start_view}
              options={[
                { value: "home", label: "Home" },
                { value: "library", label: "Library" },
              ]}
              onChange={(v) => onUpdateSettings({ default_start_view: v })}
            />
          </SettingRow>

          <SettingRow
            title="Library row density"
            description="Switch between spacious rows or compact rows showing more tracks at once."
          >
            <SegmentedGroup<TrackRowDensity>
              ariaLabel="Library row density"
              value={settings.track_row_density}
              options={[
                { value: "comfortable", label: "Comfortable" },
                { value: "compact", label: "Compact" },
              ]}
              onChange={(v) => onUpdateSettings({ track_row_density: v })}
            />
          </SettingRow>

          <SettingRow
            title="Show right Now Playing panel"
            description="Display the cover card and Up Next queue sidebar alongside Library."
          >
            <Switch
              aria-label="Show right Now Playing panel"
              checked={settings.show_right_panel}
              onCheckedChange={(v) => onUpdateSettings({ show_right_panel: v })}
            />
          </SettingRow>
        </div>
      </section>

      {/* 3. Window & System Tray */}
      <section aria-label="Window and System Tray">
        <SectionHeading>Window &amp; System Tray</SectionHeading>
        <div className="glass-card divide-y divide-[var(--line)] rounded-xl">
          <SettingRow
            icon={<Monitor className="size-4" />}
            title="Close button (X) behavior"
            description="Minimizing to tray unloads WebView2 to reclaim browser memory while audio keeps playing."
          >
            <SegmentedGroup<"tray" | "quit">
              ariaLabel="Close button behavior"
              value={settings.minimize_to_tray ? "tray" : "quit"}
              options={[
                { value: "tray", label: "Minimize to tray" },
                { value: "quit", label: "Quit application" },
              ]}
              onChange={(choice) =>
                onUpdateSettings({ minimize_to_tray: choice === "tray" })
              }
            />
          </SettingRow>

          <SettingRow
            title="Launch at Windows startup"
            description="Register Lunaria Eclipse in HKCU CurrentVersion\\Run for automatic sign-in launch."
          >
            <Switch
              aria-label="Launch at Windows startup"
              checked={settings.launch_at_startup}
              onCheckedChange={(v) => onUpdateSettings({ launch_at_startup: v })}
            />
          </SettingRow>

          <SettingRow
            title="Start minimized to tray"
            description="Launch directly into the Windows System Tray without opening the browser window."
          >
            <Switch
              aria-label="Start minimized to tray"
              checked={settings.launch_minimized_to_tray}
              onCheckedChange={(v) =>
                onUpdateSettings({ launch_minimized_to_tray: v })
              }
            />
          </SettingRow>
        </div>
      </section>

      {/* 4. Library & Scanner */}
      <section aria-label="Library and Scanner">
        <SectionHeading>Library &amp; Scanner</SectionHeading>
        <div className="glass-card divide-y divide-[var(--line)] rounded-xl">
          <SettingRow
            icon={<Filter className="size-4" />}
            title="Minimum track duration"
            description="Hide short sound clips or voice memos from Home and Library without deleting files."
          >
            <div className="flex flex-wrap items-center gap-2">
              {hiddenShortTracksCount > 0 && (
                <Badge variant="accent">{hiddenShortTracksCount} hidden</Badge>
              )}
              <SegmentedGroup<number>
                ariaLabel="Minimum track duration"
                value={settings.min_track_duration_sec}
                options={DURATION_FILTERS}
                onChange={(sec) =>
                  onUpdateSettings({ min_track_duration_sec: sec })
                }
              />
            </div>
          </SettingRow>

          <SettingRow
            title="Auto-rescan folders on launch"
            description="Automatically check watched folders for new or updated audio files at startup."
          >
            <Switch
              aria-label="Auto-rescan folders on launch"
              checked={settings.auto_rescan_on_launch}
              onCheckedChange={(v) =>
                onUpdateSettings({ auto_rescan_on_launch: v })
              }
            />
          </SettingRow>

          <div className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[13px] font-medium text-[var(--text-primary)]">
                  Excluded Folders (Blacklist)
                </div>
                <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Folder names or full paths skipped during parallel scanning.
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Button type="button" variant="glass" size="sm" onClick={onPickExcludedFolder}>
                  <FolderPlus className="size-3.5" />
                  Pick folder
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={onResetExcludedFolders}>
                  <RotateCcw className="size-3.5" />
                  Reset defaults
                </Button>
              </div>
            </div>

            {settings.excluded_folders.length === 0 ? (
              <p className="text-xs text-[var(--text-faint)]">No excluded folders configured.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {settings.excluded_folders.map((rule) => (
                  <span
                    key={rule}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-black/30 px-2.5 py-1 text-xs text-[var(--text-primary)]"
                  >
                    <span className="max-w-[260px] truncate">{rule}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveExcludedFolder(rule)}
                      aria-label={`Remove excluded rule ${rule}`}
                      className="grid size-4 place-items-center rounded text-[var(--text-muted)] transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitExcludedRule();
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                value={excludeInput}
                onChange={(e) => setExcludeInput(e.target.value)}
                placeholder="Folder name or path (e.g. Samples, D:\\TempAudio)"
                aria-label="Add excluded folder rule"
                className="h-8 min-w-[220px] flex-1 rounded-lg border border-[var(--line)] bg-black/30 px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)]/60 focus:outline-none"
              />
              <Button type="submit" size="sm" disabled={!excludeInput.trim()}>
                Add rule
              </Button>
            </form>
          </div>
        </div>
      </section>

      {/* 5. Integrations, Maintenance & Shortcuts */}
      <section aria-label="Integrations, Maintenance, and Shortcuts">
        <SectionHeading>Integrations, Maintenance &amp; Shortcuts</SectionHeading>
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          {/* Discord Rich Presence */}
          <div className="glass-card flex flex-col gap-4 rounded-xl p-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                  <MessageSquare className="size-4 text-[var(--accent)]" />
                  Discord Rich Presence
                </div>
                <Switch
                  aria-label="Enable Discord Rich Presence"
                  checked={settings.discord_rpc_enabled}
                  onCheckedChange={(v) =>
                    onUpdateSettings({ discord_rpc_enabled: v })
                  }
                />
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Sends your activity to the Discord app on this PC over a local Windows Named Pipe.
              </p>
              <Badge>{host.discord_status_label}</Badge>
              <p className="text-[11px] text-[var(--text-muted)]">
                An ACK that omits image data means Discord did not report resolution; it does not prove the image failed.
              </p>
            </div>

            <div className="space-y-3 border-t border-[var(--line)] pt-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-[var(--text-primary)]">
                    Find album covers online
                  </span>
                  <Switch
                    aria-label="Find album covers online for Discord"
                    aria-describedby="discord-cover-lookup-help"
                    checked={settings.discord_cover_art_lookup_enabled}
                    onCheckedChange={(v) =>
                      onUpdateSettings({ discord_cover_art_lookup_enabled: v })
                    }
                  />
                </div>
                <p id="discord-cover-lookup-help" className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                  Uses the internet. While a song plays, Lunaria sends its artist and album names to MusicBrainz and
                  checks Cover Art Archive for a cover. Audio, embedded artwork, and file paths stay on this PC. If no
                  cover is found, Discord shows your image below or the Eclipse vinyl.
                </p>
                {settings.discord_cover_art_lookup_enabled && (
                  <p className="text-[11px] text-[var(--text-muted)]" role="status">
                    {host.discord_cover_art_status}
                  </p>
                )}
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-[var(--text-primary)]">
                  Show codec &amp; WASAPI quality badge
                </span>
                <Switch
                  aria-label="Show codec and WASAPI quality in Discord"
                  checked={settings.discord_show_codec}
                  onCheckedChange={(v) =>
                    onUpdateSettings({ discord_show_codec: v })
                  }
                />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdateSettings({ discord_client_id: clientIdInput.trim() });
                }}
                className="space-y-1.5"
              >
                <label className="block text-[11px] text-[var(--text-muted)]">
                  Custom Discord Application ID (leave blank for built-in)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={clientIdInput}
                    onChange={(e) => setClientIdInput(e.target.value)}
                    placeholder="Default Lunaria App ID"
                    aria-label="Custom Discord Client ID"
                    aria-invalid={!clientIdIsValid}
                    inputMode="numeric"
                    maxLength={20}
                    className="mono-tabular h-8 min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-black/30 px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)]/60 focus:outline-none"
                  />
                  <Button type="submit" size="sm" disabled={!clientIdDirty || !clientIdIsValid}>
                    Save
                  </Button>
                  {settings.discord_client_id && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setClientIdInput("");
                        onUpdateSettings({ discord_client_id: "" });
                      }}
                    >
                      Reset
                    </Button>
                  )}
                </div>
                {!clientIdIsValid && (
                  <p className="text-[11px] text-rose-300" role="alert">
                    Use a non-zero numeric Discord Application ID of at most 20 digits.
                  </p>
                )}
              </form>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdateSettings({
                    discord_large_image_url: largeImageUrlInput.trim(),
                  });
                }}
                className="space-y-1.5"
              >
                <label className="block text-[11px] text-[var(--text-muted)]">
                  Discord Large Image URL (blank uses built-in artwork)
                </label>
                <input
                  type="url"
                  value={largeImageUrlInput}
                  onChange={(e) => setLargeImageUrlInput(e.target.value)}
                  placeholder="https://example.com/image.gif"
                  aria-label="Discord Large Image URL"
                  aria-invalid={!largeImageUrlIsValid}
                  aria-describedby="discord-image-url-help"
                  className="mono-tabular h-8 w-full min-w-0 rounded-lg border border-[var(--line)] bg-black/30 px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)]/60 focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!largeImageUrlDirty || !largeImageUrlIsValid}
                  >
                    Save artwork URL
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setLargeImageUrlInput(LUNARIA_ECLIPSE_GIF_URL);
                      onUpdateSettings({
                        discord_large_image_url: LUNARIA_ECLIPSE_GIF_URL,
                      });
                    }}
                    disabled={
                      settings.discord_large_image_url === LUNARIA_ECLIPSE_GIF_URL
                    }
                  >
                    Use Lunaria Eclipse GIF
                  </Button>
                  {settings.discord_large_image_url && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setLargeImageUrlInput("");
                        onUpdateSettings({ discord_large_image_url: "" });
                      }}
                    >
                      Clear
                    </Button>
                  )}
                </div>
                <p id="discord-image-url-help" className="text-[11px] text-[var(--text-muted)]">
                  {largeImageUrlError || "Use a public direct image URL. Lunaria sends its URL over local IPC; it does not fetch user-provided URLs."}
                </p>
                {hasSignedDiscordAttachmentUrl && (
                  <p className="text-[11px] leading-relaxed text-amber-200/80" role="note">
                    Discord attachment links expire. Lunaria sends the CDN path without its signature parameters. If the image stays blank, use the built-in GIF or a stable public image URL.
                  </p>
                )}
              </form>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <StreamOverlaySettings
              settings={settings}
              host={host}
              onUpdateSettings={onUpdateSettings}
              onPreview={onPreviewStreamOverlay}
            />

            {/* Storage & Maintenance */}
            <div className="glass-card flex flex-col gap-4 rounded-xl p-4">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                  <ShieldCheck className="size-4 text-[var(--accent)]" />
                  Storage &amp; Maintenance
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                  Closing to tray destroys WebView2 and terminates msedgewebview2.exe while WASAPI playback continues in the background.
                </p>
                <dl className="mono-tabular grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
                  <dt>Host memory</dt>
                  <dd className="text-[var(--text-primary)]">{host.host_memory_mb.toFixed(1)} MB</dd>
                  <dt>WebView2 PID</dt>
                  <dd className="text-[var(--text-primary)]">{host.webview_pid || "—"}</dd>
                  <dt>Storage mode</dt>
                  <dd className="text-[var(--text-primary)]">
                    {host.is_portable ? "Portable ./data" : "AppData Local"}
                  </dd>
                  <dt>Artwork cache</dt>
                  <dd className="text-[var(--text-primary)]">
                    {host.artwork_cache_mb.toFixed(1)} MB · {host.artwork_cache_files}{" "}
                    {host.artwork_cache_files === 1 ? "file" : "files"}
                  </dd>
                </dl>
                <div className="mono-tabular flex items-center gap-2 rounded-lg border border-[var(--line)] bg-black/25 px-2.5 py-1.5 text-[11px] text-[var(--text-muted)]">
                  <Database className="size-3.5 shrink-0 text-[var(--accent)]" />
                  <span className="truncate" title={host.db_path}>
                    {host.db_path}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3">
                <Button type="button" variant="glass" size="sm" onClick={onOpenDataFolder}>
                  <FolderOpen className="size-3.5" />
                  Open Data Folder
                </Button>
                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  disabled={scanning}
                  onClick={onClearArtworkCache}
                >
                  <Trash2 className="size-3.5" />
                  Rebuild Artwork Cache
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={onQuitApp}
                  className="ml-auto"
                >
                  <Power className="size-3.5" />
                  Quit Host
                </Button>
              </div>
            </div>
          </div>

          {/* Keyboard Shortcuts */}
          <div className="glass-card space-y-3 rounded-xl p-4 lg:col-span-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Keyboard className="size-4 text-[var(--accent)]" />
              Keyboard Shortcuts
            </div>
            <div className="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
              {SHORTCUTS.map((item) => (
                <div
                  key={item.action}
                  className="flex items-center justify-between gap-3 border-b border-[var(--line)]/60 py-1.5 text-xs last:border-b-0"
                >
                  <span className="text-[var(--text-muted)]">{item.action}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    {item.keys.map((k) => (
                      <kbd
                        key={k}
                        className="mono-tabular rounded border border-[var(--line)] bg-black/35 px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--text-primary)]"
                      >
                        {k}
                      </kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. About Footer */}
      <footer className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
        <div className="flex items-center gap-3">
          <svg
            className="size-7 shrink-0 rounded-[7px]"
            viewBox="0 0 108 108"
            fill="none"
            aria-hidden="true"
          >
            <rect
              x="1.5"
              y="1.5"
              width="105"
              height="105"
              rx="22.5"
              fill="var(--accent-fill)"
              stroke="#f2f0f526"
              strokeWidth="3"
            />
            <path
              fill="#f2f0f5"
              d="M 27.43 23 H 33.33 A 4.43 4.43 0 0 1 37.76 27.43 V 64.33 A 5.9 5.9 0 0 0 43.67 70.24 H 80.57 A 4.43 4.43 0 0 1 85 74.67 V 80.57 A 4.43 4.43 0 0 1 80.57 85 H 27.43 A 4.43 4.43 0 0 1 23 80.57 V 27.43 A 4.43 4.43 0 0 1 27.43 23 Z M 82.27 46.44 A 17.71 17.71 0 1 1 67.14 24.6 A 13.29 13.29 0 1 0 82.27 46.44 Z M 70.24 39.98 A 4.06 4.06 0 1 1 78.36 39.98 A 4.06 4.06 0 1 1 70.24 39.98 Z"
            />
          </svg>
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Lunaria Eclipse v{host.app_version}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Tauri v2 · Rust · WASAPI · 64-bit DSP
            </div>
          </div>
        </div>
        <a
          href="/fonts/LICENSE-inter.txt"
          download="Inter-OFL.txt"
          className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] transition-colors hover:text-[var(--accent)]"
        >
          Inter font license
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      </footer>
    </div>
  );
}
