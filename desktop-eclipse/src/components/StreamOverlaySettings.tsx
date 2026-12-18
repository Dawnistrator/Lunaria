import { useEffect, useId, useRef, useState } from "react";
import { Cast, Check, Copy, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SegmentedGroup } from "@/components/ui/segmented-group";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import type {
  HostTelemetryDto,
  SettingsDto,
  StreamOverlayPanelColor,
  StreamOverlayStyle,
  UpdateSettingsPayload,
} from "@/types/eclipse";

const DESIGNS: { style: StreamOverlayStyle; name: string; size: string }[] = [
  { style: "card", name: "Card", size: "600 × 176" },
  { style: "vinyl", name: "Vinyl", size: "360 × 456" },
  { style: "bar", name: "Bar", size: "640 × 64" },
  { style: "lyrics", name: "Lyrics", size: "800 × 200" },
];
const PANEL_COLORS: { value: StreamOverlayPanelColor; label: string; help: string }[] = [
  { value: "theme", label: "Theme", help: "Dark, or light when Light theme is on." },
  {
    value: "cover",
    label: "Album cover",
    help: "Each song tints the panel with its album cover. Songs without a cover use the theme.",
  },
  {
    value: "custom",
    label: "Custom",
    help: "The text turns dark or light so it stays readable on your color.",
  },
];
const DEFAULT_CUSTOM_ACCENT = "#9ab0ff";
const COLOR_SAVE_DELAY_MS = 250;

interface StreamOverlaySettingsProps {
  settings: SettingsDto;
  host: HostTelemetryDto;
  onUpdateSettings: (patch: UpdateSettingsPayload) => void;
  onPreview: (style: StreamOverlayStyle) => void;
}

function SwitchRow({
  label,
  help,
  checked,
  onChange,
}: {
  label: string;
  help?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <label htmlFor={id} className="cursor-pointer text-xs text-[var(--text-primary)]">
          {label}
        </label>
        {help && (
          <p id={`${id}-help`} className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            {help}
          </p>
        )}
      </div>
      <Switch
        id={id}
        aria-describedby={help ? `${id}-help` : undefined}
        checked={checked}
        onCheckedChange={onChange}
      />
    </div>
  );
}

/** Follows the thumb while it is dragged and saves once it is released. */
function SliderRow({
  label,
  unit,
  saved,
  min,
  max,
  step,
  onSave,
}: {
  label: string;
  unit: string;
  saved: number;
  min: number;
  max: number;
  step: number;
  onSave: (next: number) => void;
}) {
  const [value, setValue] = useState(saved);

  useEffect(() => {
    setValue(saved);
  }, [saved]);

  return (
    <div className="flex min-h-5 items-center justify-between gap-3">
      <span className="text-xs text-[var(--text-primary)]">{label}</span>
      <div className="flex items-center gap-2">
        <span className="mono-tabular text-right text-[11px] text-[var(--text-muted)]">
          {value}
          {unit}
        </span>
        <div className="w-28">
          <Slider
            aria-label={label}
            min={min}
            max={max}
            step={step}
            value={[value]}
            onValueChange={([next]) => setValue(next ?? saved)}
            onValueCommit={([next]) => onSave(next ?? saved)}
          />
        </div>
      </div>
    </div>
  );
}

/** The picker reports every step of a drag, so this saves only once the color settles. */
function ColorPicker({
  label,
  saved,
  onSave,
}: {
  label: string;
  saved: string;
  onSave: (hex: string) => void;
}) {
  const [value, setValue] = useState(saved);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setValue(saved);
  }, [saved]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const change = (hex: string) => {
    setValue(hex);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => onSave(hex), COLOR_SAVE_DELAY_MS);
  };

  return (
    <input
      type="color"
      value={value}
      onChange={(e) => change(e.target.value)}
      aria-label={label}
      className="h-7 w-10 shrink-0 cursor-pointer rounded-lg border border-[var(--line)] bg-black/30 p-1"
    />
  );
}

export function StreamOverlaySettings({
  settings,
  host,
  onUpdateSettings,
  onPreview,
}: StreamOverlaySettingsProps) {
  const [copyResult, setCopyResult] = useState<{ style: StreamOverlayStyle; ok: boolean } | null>(
    null,
  );
  const panelColor = settings.stream_overlay_panel_color;

  useEffect(() => {
    if (!copyResult) return;
    const timer = window.setTimeout(() => setCopyResult(null), 2000);
    return () => window.clearTimeout(timer);
  }, [copyResult]);

  const overlayUrl = (style: StreamOverlayStyle) =>
    `http://127.0.0.1:${host.stream_overlay_port}/${style}`;

  const copyUrl = (style: StreamOverlayStyle) => {
    void navigator.clipboard.writeText(overlayUrl(style)).then(
      () => setCopyResult({ style, ok: true }),
      () => setCopyResult({ style, ok: false }),
    );
  };

  return (
    <div className="glass-card space-y-3 rounded-xl p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <Cast className="size-4 text-[var(--accent)]" aria-hidden="true" />
          Stream overlay
        </div>
        <Switch
          aria-label="Enable stream overlay"
          aria-describedby="stream-overlay-help"
          checked={settings.stream_overlay_enabled}
          onCheckedChange={(v) => onUpdateSettings({ stream_overlay_enabled: v })}
        />
      </div>
      <p id="stream-overlay-help" className="text-xs leading-relaxed text-[var(--text-muted)]">
        Shows the playing song in OBS and other streaming apps on this PC. It works without the internet, and other
        devices cannot open it.
      </p>

      {settings.stream_overlay_enabled && (
        <>
          <Badge role="status">{host.stream_overlay_status}</Badge>

          <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {DESIGNS.map(({ style, name, size }) => {
              const result = copyResult?.style === style ? copyResult : null;
              return (
                <li key={style} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-[var(--text-primary)]">
                      {name}
                      <span className="mono-tabular ml-2 text-[11px] text-[var(--text-muted)]">{size}</span>
                    </div>
                    <div className="mono-tabular truncate text-[11px] text-[var(--text-muted)] select-text">
                      {overlayUrl(style)}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Preview ${name} in your browser`}
                    onClick={() => onPreview(style)}
                  >
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                    Preview
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    aria-label={`Copy ${name} URL`}
                    className="w-24"
                    onClick={() => copyUrl(style)}
                  >
                    {result?.ok ? (
                      <Check className="size-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                    )}
                    {result ? (result.ok ? "Copied" : "Failed") : "Copy URL"}
                  </Button>
                </li>
              );
            })}
          </ul>
          <p className={cn("text-[11px] text-rose-300", copyResult?.ok !== false && "sr-only")} role="status">
            {copyResult && (copyResult.ok ? "URL copied" : "Could not copy. Select the URL and press Ctrl+C.")}
          </p>

          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            In OBS, add a <strong className="font-medium text-[var(--text-primary)]">Browser</strong> source, paste a
            URL, and enter the size shown. If OBS was open before Lunaria, open the source&apos;s properties and choose{" "}
            <strong className="font-medium text-[var(--text-primary)]">Refresh cache of current page</strong>.
          </p>

          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            Lyrics come from an .lrc file next to the song or from its tags. The Lyrics design hides when a song has no
            lyrics with timestamps.
          </p>

          <div className="space-y-3 border-t border-[var(--line)] pt-3">
            <SwitchRow
              label="Hide while paused"
              checked={settings.stream_overlay_hide_when_paused}
              onChange={(v) => onUpdateSettings({ stream_overlay_hide_when_paused: v })}
            />
            <SwitchRow
              label="Show only when a new song starts"
              help="The overlay hides again after a few seconds. The Lyrics design stays on screen."
              checked={settings.stream_overlay_new_songs_only}
              onChange={(v) => onUpdateSettings({ stream_overlay_new_songs_only: v })}
            />
            {settings.stream_overlay_new_songs_only && (
              <SliderRow
                label="Show each song for"
                unit=" s"
                min={3}
                max={30}
                step={1}
                saved={settings.stream_overlay_new_song_seconds}
                onSave={(v) => onUpdateSettings({ stream_overlay_new_song_seconds: v })}
              />
            )}
            <SwitchRow
              label="Show the next song"
              help="Replaces the artist during the last 15 seconds of a song."
              checked={settings.stream_overlay_show_next}
              onChange={(v) => onUpdateSettings({ stream_overlay_show_next: v })}
            />
          </div>

          <div className="space-y-3 border-t border-[var(--line)] pt-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <span className="text-xs text-[var(--text-primary)]">Panel color</span>
                <div className="flex items-center gap-3">
                  {panelColor === "custom" && (
                    <ColorPicker
                      label="Custom panel color"
                      saved={settings.stream_overlay_panel_hex}
                      onSave={(hex) => onUpdateSettings({ stream_overlay_panel_hex: hex })}
                    />
                  )}
                  <SegmentedGroup<StreamOverlayPanelColor>
                    ariaLabel="Panel color"
                    value={panelColor}
                    options={PANEL_COLORS}
                    onChange={(v) => onUpdateSettings({ stream_overlay_panel_color: v })}
                  />
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                {PANEL_COLORS.find((option) => option.value === panelColor)?.help}
              </p>
            </div>
            {panelColor !== "custom" && (
              <SwitchRow
                label="Light theme"
                checked={settings.stream_overlay_light_theme}
                onChange={(v) => onUpdateSettings({ stream_overlay_light_theme: v })}
              />
            )}
            <SliderRow
              label="Panel opacity"
              unit="%"
              min={0}
              max={100}
              step={5}
              saved={settings.stream_overlay_panel_opacity}
              onSave={(v) => onUpdateSettings({ stream_overlay_panel_opacity: v })}
            />
            <SwitchRow
              label="Show cover"
              checked={settings.stream_overlay_show_cover}
              onChange={(v) => onUpdateSettings({ stream_overlay_show_cover: v })}
            />
            <SwitchRow
              label="Show progress"
              checked={settings.stream_overlay_show_progress}
              onChange={(v) => onUpdateSettings({ stream_overlay_show_progress: v })}
            />
            {settings.stream_overlay_show_progress && (
              <div className="flex min-h-7 items-center justify-between gap-3">
                <span className="text-xs text-[var(--text-primary)]">Progress color from album cover</span>
                <div className="flex items-center gap-3">
                  {settings.stream_overlay_accent_hex && (
                    <ColorPicker
                      label="Custom progress color"
                      saved={settings.stream_overlay_accent_hex}
                      onSave={(hex) => onUpdateSettings({ stream_overlay_accent_hex: hex })}
                    />
                  )}
                  <Switch
                    aria-label="Take the overlay's progress color from the album cover"
                    checked={!settings.stream_overlay_accent_hex}
                    onCheckedChange={(v) =>
                      onUpdateSettings({ stream_overlay_accent_hex: v ? "" : DEFAULT_CUSTOM_ACCENT })
                    }
                  />
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
