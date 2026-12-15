import React from "react";
import { AudioLines, Disc3, ListX, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { artworkSrc, cn, formatDuration, formatSpecShort } from "@/lib/utils";
import type { Track } from "@/types/eclipse";

interface QueueViewProps {
  tracks: Track[];
  queueIds: string[];
  currentIndex: number | null;
  onPlayTrack: (trackId: string) => void;
  onRemoveFromQueue: (index: number) => void;
  onClearQueue: () => void;
}

export function QueueView({
  tracks,
  queueIds,
  currentIndex,
  onPlayTrack,
  onRemoveFromQueue,
  onClearQueue,
}: QueueViewProps) {
  const byId = React.useMemo(() => {
    const map = new Map<string, Track>();
    tracks.forEach((t) => map.set(t.id, t));
    return map;
  }, [tracks]);

  const queueTracks = queueIds
    .map((id, idx) => ({ track: byId.get(id), idx }))
    .filter((item): item is { track: Track; idx: number } => Boolean(item.track));

  return (
    <div className="space-y-5 pt-5 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.03em] text-[var(--text-primary)]">
            Playback Queue
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">
            {queueTracks.length} {queueTracks.length === 1 ? "track" : "tracks"} persisted in SQLite
          </p>
        </div>

        <Button
          variant="glass"
          size="sm"
          onClick={onClearQueue}
          disabled={queueTracks.length === 0}
        >
          <ListX className="h-3.5 w-3.5" />
          Clear Up Next
        </Button>
      </div>

      {queueTracks.length === 0 ? (
        <div className="glass-card rounded-xl p-8 text-center">
          <p className="text-sm font-medium text-slate-100">Queue is empty</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Click any song in Library to start playback and build the queue.
          </p>
        </div>
      ) : (
        <div className="space-y-0.5">
          {queueTracks.map(({ track, idx }) => {
            const active = idx === currentIndex;
            const art = artworkSrc(track.artwork_hash, track.artwork_uri);
            return (
              <div
                key={`${track.id}-${idx}`}
                onClick={() => onPlayTrack(track.id)}
                className={cn(
                  "grid grid-cols-[2rem_2.5rem_minmax(0,1fr)_auto_3.25rem_2.25rem] items-center gap-3 rounded-lg px-3 py-2 transition-colors cursor-pointer",
                  active
                    ? "bg-[var(--active-surface)] ring-1 ring-[var(--accent)]/30"
                    : "hover:bg-[var(--surface-hover)]",
                )}
              >
                <div className="mono-tabular flex items-center justify-center text-[11px] text-[var(--text-muted)]">
                  {active ? (
                    <AudioLines aria-hidden="true" className="size-3.5 text-[var(--accent)]" />
                  ) : (
                    idx + 1
                  )}
                </div>
                <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-md border border-[var(--line)] bg-[var(--cover-surface)]">
                  {art ? (
                    <img src={art} alt="" className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <Disc3 className="h-4 w-4 text-[var(--text-muted)]" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className={cn("truncate text-sm font-semibold", active ? "text-[var(--accent)]" : "text-[var(--text-primary)]")}>
                    {track.title}
                  </div>
                  <div className="truncate text-xs text-[var(--text-muted)]">
                    {track.artist}
                  </div>
                </div>
                <Badge className="whitespace-nowrap">{formatSpecShort(track.audio_spec)}</Badge>
                <div className={cn("mono-tabular text-right text-[11px]", active ? "text-[var(--accent)]" : "text-[var(--text-muted)]")}>
                  {formatDuration(track.duration_ms)}
                </div>
                <button
                  type="button"
                  aria-label="Remove from queue"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveFromQueue(idx);
                  }}
                  className="inline-flex size-8 items-center justify-center justify-self-center rounded-lg text-[var(--text-muted)] transition hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
