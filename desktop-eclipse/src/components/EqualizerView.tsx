import { useEffect, useRef } from "react";
import { Cpu, FileUp, Save, Sliders, Speaker, Trash2 } from "lucide-react";
import { OutputDeviceSelect } from "@/components/OutputDeviceSelect";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { cn, normalizeDeviceKey } from "@/lib/utils";
import type {
  AudioDeviceInfo,
  AudioOutputMode,
  AudioSignalPath,
  DeviceEqProfile,
  EqPresetDto,
  EqualizerSettings,
  ReplayGainMode,
} from "@/types/eclipse";

const BAND_FREQS = ["31", "62", "125", "250", "500", "1k", "2k", "4k", "8k", "16k"];
const REPLAY_MODES: ReplayGainMode[] = ["Off", "Track", "Album"];

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      Number.parseInt(clean.slice(0, 2), 16),
      Number.parseInt(clean.slice(2, 4), 16),
      Number.parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [154, 176, 255];
}

interface EqualizerViewProps {
  equalizer: EqualizerSettings;
  presets: EqPresetDto[];
  bodeCurve: [number, number][];
  devices: AudioDeviceInfo[];
  preferredDeviceId: string | null;
  isUpdatingAudioOutput: boolean;
  outputMode: AudioOutputMode;
  signalPath: AudioSignalPath;
  speed: number;
  deviceEqProfiles: DeviceEqProfile[];
  accentHex: string;
  onUpdateEqualizer: (next: EqualizerSettings) => void;
  onApplyPreset: (name: string) => void;
  onImportAutoEq: () => void;
  onSetOutputMode: (mode: AudioOutputMode) => void;
  onSetOutputDevice: (deviceId: string | null) => void;
  onSetSpeed: (speed: number) => void;
  onSaveDeviceEq: () => void;
  onApplyDeviceEq: (key: string) => void;
  onDeleteDeviceEq: (key: string) => void;
}

export function EqualizerView({
  equalizer,
  presets,
  bodeCurve,
  devices,
  preferredDeviceId,
  isUpdatingAudioOutput,
  outputMode,
  signalPath,
  speed,
  deviceEqProfiles,
  accentHex,
  onUpdateEqualizer,
  onApplyPreset,
  onImportAutoEq,
  onSetOutputMode,
  onSetOutputDevice,
  onSetSpeed,
  onSaveDeviceEq,
  onApplyDeviceEq,
  onDeleteDeviceEq,
}: EqualizerViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const currentDevKey = normalizeDeviceKey(signalPath.output_device_name || "");
  const hasSavedDeviceEq = deviceEqProfiles.some((p) => p.device_key === currentDevKey);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w <= 0 || h <= 0) return;

    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Subtle grid lines (-12, 0, +12 dB)
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    [0.2, 0.5, 0.8].forEach((frac) => {
      ctx.beginPath();
      ctx.moveTo(0, h * frac);
      ctx.lineTo(w, h * frac);
      ctx.stroke();
    });

    if (bodeCurve.length < 2) return;

    const toXY = (freq: number, db: number): [number, number] => {
      const clampedFreq = Math.max(20, Math.min(20000, freq));
      const x = (Math.log10(clampedFreq / 20) / Math.log10(20000 / 20)) * w;
      const clampedDb = Math.max(-15, Math.min(15, db));
      const y = h * 0.5 - (clampedDb / 15) * (h * 0.42);
      return [x, y];
    };

    ctx.beginPath();
    bodeCurve.forEach(([f, db], i) => {
      const [x, y] = toXY(f, db);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = accentHex || "#9AB0FF";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Ambient gradient fill under Bode curve relative to 0 dB center
    ctx.lineTo(w, h * 0.5);
    ctx.lineTo(0, h * 0.5);
    ctx.closePath();
    const [r, g, b] = hexToRgbTuple(accentHex || "#9AB0FF");
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.22)`);
    grad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.03)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.14)`);
    ctx.fillStyle = grad;
    ctx.fill();
  }, [bodeCurve, accentHex]);

  const setBandGain = (idx: number, val: number) => {
    const nextBands = [...equalizer.band_gains_db];
    nextBands[idx] = val;
    onUpdateEqualizer({
      ...equalizer,
      enabled: true,
      active_preset_name: "Custom",
      band_gains_db: nextBands,
    });
  };

  return (
    <div className="space-y-5 pt-5 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.03em] text-[var(--text-primary)]">
            Equalizer &amp; 64-Bit Audio Engine
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">
            RBJ Biquads + AutoEQ Parametric + WSOLA Speed + WASAPI Output
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button variant="glass" size="sm" onClick={onImportAutoEq}>
            <FileUp className="h-3.5 w-3.5 text-[var(--accent)]" />
            Import AutoEQ .txt
          </Button>
          <div className="glass-card flex items-center gap-2.5 rounded-xl px-3 py-1.5">
            <span className="text-xs font-medium text-slate-200">Master EQ</span>
            <Switch
              checked={equalizer.enabled}
              onCheckedChange={(checked) =>
                onUpdateEqualizer({ ...equalizer, enabled: checked })
              }
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.45fr_1fr]">
        {/* Left: Presets + Bode Curve + 10-band Vertical Sliders + Mix */}
        <div className="glass-card space-y-4 rounded-xl p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {presets.map((p) => {
              const active = equalizer.active_preset_name === p.name && equalizer.enabled;
              return (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => onApplyPreset(p.name)}
                  className={cn(
                    "rounded-lg border px-3 py-1 text-xs font-medium transition cursor-pointer",
                    active
                      ? "border-[var(--accent)]/60 bg-[var(--accent-fill)] text-white"
                      : "border-[var(--line)] bg-white/[0.04] text-slate-300 hover:bg-white/[0.09]",
                  )}
                >
                  {p.name}
                </button>
              );
            })}
            {equalizer.parametric_filters.length > 0 && (
              <Badge variant="accent">
                AutoEQ: {equalizer.parametric_filters.length} filters
              </Badge>
            )}
          </div>

          <div className="h-36 w-full rounded-xl border border-[var(--line)] bg-black/35 p-2">
            <canvas ref={canvasRef} className="h-full w-full" />
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="grid min-w-[460px] grid-cols-10 gap-1.5">
              {BAND_FREQS.map((lbl, idx) => {
                const gain = equalizer.band_gains_db[idx] ?? 0;
                return (
                  <div
                    key={lbl}
                    className="flex flex-col items-center gap-2 rounded-xl border border-[var(--line)] bg-black/25 py-2.5 px-1"
                  >
                    <span className="mono-tabular text-[10px] text-[var(--accent)]">
                      {gain >= 0 ? `+${gain.toFixed(1)}` : gain.toFixed(1)} dB
                    </span>
                    <div className="h-28 flex items-center justify-center">
                      <Slider
                        orientation="vertical"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={[gain]}
                        onValueChange={([v]) => setBandGain(idx, v ?? 0)}
                      />
                    </div>
                    <span className="mono-tabular text-[10px] text-slate-400">{lbl}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-white/[0.08] pt-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Preamp Headroom</span>
                <span className="mono-tabular text-[var(--accent)]">
                  {equalizer.preamp_db.toFixed(1)} dB
                </span>
              </div>
              <Slider
                min={-12}
                max={12}
                step={0.5}
                value={[equalizer.preamp_db]}
                onValueChange={([v]) =>
                  onUpdateEqualizer({ ...equalizer, preamp_db: v ?? 0 })
                }
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-300">
                <span>L / R Balance</span>
                <span className="mono-tabular text-[var(--accent)]">
                  {equalizer.channel_balance.toFixed(2)}
                </span>
              </div>
              <Slider
                min={-1}
                max={1}
                step={0.05}
                value={[equalizer.channel_balance]}
                onValueChange={([v]) =>
                  onUpdateEqualizer({ ...equalizer, channel_balance: v ?? 0 })
                }
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Crossfade Overlap</span>
                <span className="mono-tabular text-[var(--accent)]">
                  {equalizer.crossfade_duration_sec}s
                </span>
              </div>
              <Slider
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

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-300">
                <span>WSOLA Playback Speed</span>
                <span className="mono-tabular text-[var(--accent)]">
                  {speed.toFixed(2)}x
                </span>
              </div>
              <Slider
                min={0.5}
                max={2.0}
                step={0.05}
                value={[speed]}
                onValueChange={([v]) => onSetSpeed(v ?? 1)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-300">Loudness normalization:</span>
              {REPLAY_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    onUpdateEqualizer({ ...equalizer, replay_gain_mode: m })
                  }
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer",
                    equalizer.replay_gain_mode === m
                      ? "border-[var(--accent)]/60 bg-[var(--accent-fill)] text-white"
                      : "border-white/10 bg-white/[0.04] text-slate-400 hover:text-white",
                  )}
                >
                  {m}
                </button>
              ))}
            </div>

            <p className="text-[11px] leading-relaxed text-slate-400">
              Uses ReplayGain or R128 tags; Lunaria does not analyze audio. Untagged tracks get no tag gain,
              though manual preamp still applies. Positive tag gain without peak data is capped at 0 dB;
              peak tags allow safe boosts. DSP is bypassed when Purist Bit-Perfect is active.
            </p>

            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <Switch
                checked={equalizer.mono_audio}
                onCheckedChange={(checked) =>
                  onUpdateEqualizer({ ...equalizer, mono_audio: checked })
                }
              />
              Mono Downmix
            </label>
          </div>
        </div>

        {/* Right: Output Device, Per-Device Auto-EQ, and Signal Path */}
        <div className="space-y-4">
          <div className="glass-card space-y-3 rounded-xl p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Speaker className="h-4 w-4 text-[var(--accent)]" />
              WASAPI Output &amp; Mode
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSetOutputMode("DspFloat32")}
                className={cn(
                  "rounded-xl border p-2.5 text-left transition cursor-pointer",
                  outputMode === "DspFloat32"
                    ? "border-[var(--accent)] bg-[var(--accent-fill)]/45 text-white"
                    : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]",
                )}
              >
                <div className="text-xs font-semibold">DSP 32-bit Float</div>
                <div className="mt-0.5 text-[10.5px] text-slate-400">
                  Shared WASAPI · Full EQ &amp; Speed
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSetOutputMode("PuristDirectBitPerfect")}
                className={cn(
                  "rounded-xl border p-2.5 text-left transition cursor-pointer",
                  outputMode === "PuristDirectBitPerfect"
                    ? "border-[var(--accent)] bg-[var(--accent-fill)]/45 text-white"
                    : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]",
                )}
              >
                <div className="text-xs font-semibold">Purist Bit-Perfect</div>
                <div className="mt-0.5 text-[10.5px] text-slate-400">
                  Exclusive WASAPI · Bypass Mixer
                </div>
              </button>
            </div>

            <OutputDeviceSelect
              devices={devices}
              preferredDeviceId={preferredDeviceId}
              disabled={isUpdatingAudioOutput}
              onChange={onSetOutputDevice}
            />

            <div className="border-t border-white/[0.08] pt-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Sliders className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Per-Device Auto-EQ
                </div>
                <Button variant="default" size="sm" onClick={onSaveDeviceEq}>
                  <Save className="h-3 w-3" />
                  {hasSavedDeviceEq ? "Update Device EQ" : "Save for Device"}
                </Button>
              </div>
              <p className="mt-1 truncate text-[11px] text-slate-400">
                Active: {signalPath.output_device_name}
              </p>

              {deviceEqProfiles.length > 0 && (
                <div className="mt-2.5 space-y-1.5">
                  {deviceEqProfiles.map((prof) => (
                    <div
                      key={prof.device_key}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-black/25 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-slate-100">
                          {prof.device_name}
                        </div>
                        <div className="mono-tabular text-[10.5px] text-slate-400">
                          {prof.equalizer.active_preset_name} · Preamp{" "}
                          {prof.equalizer.preamp_db.toFixed(1)} dB
                        </div>
                      </div>
                      <div className="flex gap-1">
                        <Button
                          variant="glass"
                          size="sm"
                          onClick={() => onApplyDeviceEq(prof.device_key)}
                        >
                          Apply
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onDeleteDeviceEq(prof.device_key)}
                          aria-label="Delete device profile"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-300" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="glass-card space-y-2.5 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Cpu className="h-4 w-4 text-[var(--accent)]" />
                Honest Signal Path
              </div>
              {signalPath.is_bit_perfect_active && (
                <Badge variant="hires">BIT-PERFECT</Badge>
              )}
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="rounded-xl border border-white/[0.07] bg-black/25 px-3 py-2">
                <div className="mono-tabular text-[10px] text-slate-400">01 · SOURCE</div>
                <div className="mono-tabular text-slate-100">
                  {signalPath.source_format_label}
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-black/25 px-3 py-2">
                <div className="mono-tabular text-[10px] text-slate-400">02 · DECODER</div>
                <div className="mono-tabular text-slate-100">{signalPath.decoder_name}</div>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-black/25 px-3 py-2">
                <div className="mono-tabular text-[10px] text-slate-400">
                  03 · PROCESSING &amp; WASAPI
                </div>
                <div className="mono-tabular space-y-0.5 text-[11px] text-slate-200">
                  {signalPath.processing_chain.map((step, i) => (
                    <div key={`${step}-${i}`}>{step}</div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-black/25 px-3 py-2">
                <div className="mono-tabular text-[10px] text-slate-400">04 · ENDPOINT</div>
                <div className="mono-tabular text-slate-100">
                  {signalPath.output_device_name} · {signalPath.output_encoding_label} (
                  {signalPath.output_sample_rate_hz} Hz)
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
