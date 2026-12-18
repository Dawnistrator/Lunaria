import { useState } from "react";
import {
  ChevronRight,
  Captions,
  Disc3,
  Heart,
  ListMusic,
  Maximize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  Speaker,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { artworkSrc, cn, formatDuration, formatSpecShort } from "@/lib/utils";
import type { PlaybackSnapshotDto, RepeatMode, Track } from "@/types/eclipse";

interface PlaybackDockProps {
  track: Track | null;
  playback: PlaybackSnapshotDto;
  shuffle: boolean;
  repeatMode: RepeatMode;
  nowPlayingOpen: boolean;
  onExpandNowPlaying: () => void;
  onOpenAudioOutput: () => void;
  onOpenQueue: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeekMs: (ms: number) => void;
  /** `save` is set once the slider is released. */
  onSetVolume: (vol: number, save?: boolean) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleFavorite: (trackId: string) => void;
}

export function PlaybackDock({
  track,
  playback,
  shuffle,
  repeatMode,
  nowPlayingOpen,
  onExpandNowPlaying,
  onOpenAudioOutput,
  onOpenQueue,
  onTogglePlay,
  onPrev,
  onNext,
  onSeekMs,
  onSetVolume,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleFavorite,
}: PlaybackDockProps) {
  const [scrubMs, setScrubMs] = useState<number | null>(null);
  const art = track ? artworkSrc(track.artwork_hash, track.artwork_uri) : null;
  const durMs = Math.max(0, playback.duration_ms || track?.duration_ms || 0);
  const displayPosMs = scrubMs !== null ? scrubMs : playback.position_ms;

  return (
    <footer className="glass-dock relative z-50 grid h-[var(--player-height)] shrink-0 grid-cols-[minmax(200px,1fr)_auto_minmax(220px,1fr)] items-center gap-4 px-4">
      <Slider
        className="dock-seek"
        min={0}
        max={Math.max(1000, durMs)}
        step={250}
        aria-label="Playback position"
        disabled={durMs === 0}
        value={[Math.min(displayPosMs, Math.max(1000, durMs))]}
        onValueChange={([value]) => setScrubMs(value ?? 0)}
        onValueCommit={([value]) => {
          setScrubMs(null);
          if (typeof value === "number") onSeekMs(value);
        }}
      />

      {/* Now Playing Thumb & Favorite */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onExpandNowPlaying}
          aria-label={nowPlayingOpen ? "Close now playing" : "Open now playing"}
          aria-expanded={nowPlayingOpen}
          className="group flex min-w-0 items-center gap-3 rounded-lg p-1 text-left transition-colors hover:bg-[var(--surface-hover)] cursor-pointer"
        >
          <div className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--card-bg)]">
            {art ? (
              <img src={art} alt="" className="h-full w-full object-cover" />
            ) : (
              <Disc3 className="h-5 w-5 text-slate-400" />
            )}
            <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition group-hover:opacity-100">
              <Maximize2 className="h-4 w-4 text-white" />
            </div>
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {track ? track.title : "No track playing"}
            </div>
            <div className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
              {track
                ? `${track.artist} · ${formatSpecShort(track.audio_spec)}`
                : "Choose a song from your library"}
            </div>
          </div>
        </button>

        {track && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => onToggleFavorite(track.id)}
                aria-label={track.is_favorite ? "Remove favorite" : "Favorite current track"}
                aria-pressed={track.is_favorite}
                className={cn(
                  "inline-flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--surface-hover)] cursor-pointer",
                  track.is_favorite ? "text-[var(--accent)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                )}
              >
                <Heart
                  className="size-4"
                  fill={track.is_favorite ? "currentColor" : "none"}
                />
              </button>
            </TooltipTrigger>
            <TooltipContent>{track.is_favorite ? "Remove favorite" : "Favorite"}</TooltipContent>
          </Tooltip>
        )}
      </div>

      {/* Center Transport */}
      <div className="flex items-center justify-center">
        <div className="flex items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-label="Shuffle"
                aria-pressed={shuffle}
                className={cn(
                  "relative inline-flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--surface-hover)] cursor-pointer",
                  shuffle ? "text-[var(--accent)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                )}
              >
                <Shuffle className="size-3.5" />
                {shuffle && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1 left-1/2 size-[3px] -translate-x-1/2 rounded-full bg-[var(--accent)]"
                  />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent>Shuffle</TooltipContent>
          </Tooltip>

          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous"
            className="inline-flex size-8 items-center justify-center rounded-lg text-[var(--text-primary)]/85 transition-colors hover:bg-[var(--surface-hover)] hover:text-white cursor-pointer"
          >
            <SkipBack className="size-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={playback.is_playing ? "Pause" : "Play"}
            className="inline-flex size-10 items-center justify-center rounded-full bg-[var(--text-primary)] text-[var(--theme-base)] transition hover:bg-white active:scale-95 cursor-pointer"
          >
            {playback.is_playing ? (
              <Pause className="size-4 fill-current" />
            ) : (
              <Play className="ml-0.5 size-4 fill-current" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            aria-label="Next"
            className="inline-flex size-8 items-center justify-center rounded-lg text-[var(--text-primary)]/85 transition-colors hover:bg-[var(--surface-hover)] hover:text-white cursor-pointer"
          >
            <SkipForward className="size-4 fill-current" />
          </button>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onCycleRepeat}
                aria-label="Repeat"
                aria-pressed={repeatMode !== "Off"}
                className={cn(
                  "relative inline-flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--surface-hover)] cursor-pointer",
                  repeatMode !== "Off" ? "text-[var(--accent)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                )}
              >
                {repeatMode === "One" ? (
                  <Repeat1 className="size-3.5" />
                ) : (
                  <Repeat className="size-3.5" />
                )}
                {repeatMode !== "Off" && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1 left-1/2 size-[3px] -translate-x-1/2 rounded-full bg-[var(--accent)]"
                  />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent>Repeat: {repeatMode}</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Right Time, Volume, Output, Lyrics & Queue */}
      <div className="flex min-w-0 items-center justify-end gap-1.5">
        <span className="mono-tabular mr-1 shrink-0 text-[11px] text-[var(--text-muted)]">
          {formatDuration(displayPosMs)} / {formatDuration(durMs)}
        </span>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={playback.muted ? "Unmute" : "Mute"}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {playback.muted ? (
                <VolumeX className="size-4 text-rose-300" />
              ) : (
                <Volume2 className="size-4" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent>{playback.muted ? "Unmute" : "Mute"}</TooltipContent>
        </Tooltip>

        <div className="w-20 shrink-0 min-[1280px]:w-24">
          <Slider
            aria-label="Volume"
            min={0}
            max={1}
            step={0.01}
            value={[playback.muted ? 0 : playback.volume]}
            onValueChange={([v]) => onSetVolume(v ?? 0.85)}
            onValueCommit={([v]) => onSetVolume(v ?? 0.85, true)}
          />
        </div>
        <output
          aria-label="Volume level"
          className="mono-tabular w-8 shrink-0 text-right text-[10px] text-[var(--text-muted)]"
        >
          {Math.round((playback.muted ? 0 : playback.volume) * 100)}%
        </output>

        <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-[var(--line)]" />

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onOpenAudioOutput}
              className="flex h-8 min-w-0 items-center gap-1.5 rounded-lg px-2 text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--accent)] cursor-pointer"
              aria-label="Change audio output"
            >
              <Speaker aria-hidden="true" className="size-3.5 shrink-0 text-[var(--accent)]" />
              <span className="hidden truncate min-[1430px]:block">Output</span>
              <ChevronRight aria-hidden="true" className="hidden size-3 shrink-0 min-[1430px]:block" />
            </button>
          </TooltipTrigger>
          <TooltipContent>{playback.selected_device?.name ?? "Audio output"}</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onExpandNowPlaying}
              aria-label="Lyrics"
              aria-expanded={nowPlayingOpen}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-[var(--text-primary)]/80 transition-colors hover:bg-[var(--surface-hover)] aria-expanded:text-[var(--accent)] cursor-pointer"
            >
              <Captions aria-hidden="true" className="size-[17px]" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Lyrics &amp; Now Playing</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onOpenQueue}
              aria-label="Open queue"
              className="grid size-8 shrink-0 place-items-center rounded-lg text-[var(--text-primary)]/80 transition-colors hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              <ListMusic aria-hidden="true" className="size-[17px]" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Open queue</TooltipContent>
        </Tooltip>
      </div>
    </footer>
  );
}
