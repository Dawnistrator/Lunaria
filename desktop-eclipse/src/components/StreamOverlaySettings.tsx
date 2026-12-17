import { useEffect, useRef, useState } from "react";
import { Cast, Check, Copy, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import type {
  HostTelemetryDto,
  SettingsDto,
  StreamOverlayStyle,
  UpdateSettingsPayload,
} from "@/types/eclipse";

const DESIGNS: { style: StreamOverlayStyle; name: string; size: string }[] = [
  { style: "card", name: "Card", size: "600 × 176" },
  { style: "vinyl", name: "Vinyl", size: "360 × 456" },
  { style: "bar", name: "Bar", size: "640 × 64" },
];
const DEFAULT_CUSTOM_ACCENT = "#9ab0ff";
const ACCENT_SAVE_DELAY_MS = 250;

interface StreamOverlaySettingsProps {
  settings: SettingsDto;
  host: HostTelemetryDto;
  onUpdateSettings: (patch: UpdateSettingsPayload) => void;
  onPreview: (style: StreamOverlayStyle) => void;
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
  const savedAccent = settings.stream_overlay_accent_hex;
  const [accentInput, setAccentInput] = useState(savedAccent);
  const accentTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setAccentInput(savedAccent);
  }, [savedAccent]);

  useEffect(() => {
    if (!copyResult) return;
    const timer = window.setTimeout(() => setCopyResult(null), 2000);
    return () => window.clearTimeout(timer);
  }, [copyResult]);

  useEffect(
    () => () => {
      if (accentTimerRef.current !== null) window.clearTimeout(accentTimerRef.current);
    },
    [],
  );

  const overlayUrl = (style: StreamOverlayStyle) =>
    `http://127.0.0.1:${host.stream_overlay_port}/${style}`;

  const copyUrl = (style: StreamOverlayStyle) => {
    void navigator.clipboard.writeText(overlayUrl(style)).then(
      () => setCopyResult({ style, ok: true }),
      () => setCopyResult({ style, ok: false }),
    );
  };

  // The color picker reports every step of a drag, so save only once it settles.
  const changeAccent = (hex: string) => {
    setAccentInput(hex);
    if (accentTimerRef.current !== null) window.clearTimeout(accentTimerRef.current);
    accentTimerRef.current = window.setTimeout(
      () => onUpdateSettings({ stream_overlay_accent_hex: hex }),
      ACCENT_SAVE_DELAY_MS,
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

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-[var(--text-primary)]">Hide while paused</span>
            <Switch
              aria-label="Hide the stream overlay while paused"
              checked={settings.stream_overlay_hide_when_paused}
              onCheckedChange={(v) => onUpdateSettings({ stream_overlay_hide_when_paused: v })}
            />
          </div>

          <div className="flex min-h-7 items-center justify-between gap-3">
            <span className="text-xs text-[var(--text-primary)]">Progress color from album cover</span>
            <div className="flex items-center gap-3">
              {accentInput && (
                <input
                  type="color"
                  value={accentInput}
                  onChange={(e) => changeAccent(e.target.value)}
                  aria-label="Custom progress color"
                  className="h-7 w-10 cursor-pointer rounded-lg border border-[var(--line)] bg-black/30 p-1"
                />
              )}
              <Switch
                aria-label="Take the overlay's progress color from the album cover"
                checked={!accentInput}
                onCheckedChange={(v) => changeAccent(v ? "" : DEFAULT_CUSTOM_ACCENT)}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
