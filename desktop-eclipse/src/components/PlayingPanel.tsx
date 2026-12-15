import { ArrowUpRight, Disc3, Maximize2, Play } from "lucide-react";
import { artworkSrc, formatDuration, formatSpecShort } from "@/lib/utils";
import type { Track } from "@/types/eclipse";

interface PlayingPanelProps {
  track: Track | null;
  tracks: Track[];
  queueIds: string[];
  currentIndex: number | null;
  onOpenNowPlaying: () => void;
  onOpenQueue: () => void;
  onPlayTrack: (trackId: string) => void;
}

export function PlayingPanel({
  track,
  tracks,
  queueIds,
  currentIndex,
  onOpenNowPlaying,
  onOpenQueue,
  onPlayTrack,
}: PlayingPanelProps) {
  const art = track ? artworkSrc(track.artwork_hash, track.artwork_uri) : null;
  const start = (currentIndex ?? -1) + 1;
  const upcomingCount = Math.max(0, queueIds.length - start);
  const queuePreview = queueIds
    .slice(start, start + 30)
    .map((id) => tracks.find((item) => item.id === id))
    .filter((item): item is Track => Boolean(item));

  return (
    <aside className="hidden w-64 shrink-0 flex-col overflow-hidden border-l border-[var(--line)] bg-[var(--panel-bg)] min-[1150px]:flex min-[1360px]:w-72">
      <section aria-labelledby="now-playing-heading" className="shrink-0 border-b border-[var(--line)] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="now-playing-heading"
            className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]"
          >
            Now playing
          </h2>
          <button
            type="button"
            onClick={onOpenNowPlaying}
            aria-label="Expand now playing"
            title="Expand now playing"
            className="grid size-7 place-items-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Maximize2 aria-hidden="true" className="size-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenNowPlaying}
          aria-label="Open now playing"
          className="group mt-2.5 block w-full overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--card-bg)] text-left transition-colors hover:border-[var(--accent)]/50 cursor-pointer"
        >
          <span className="playing-cover relative grid aspect-square w-full place-items-center overflow-hidden text-[var(--accent)]">
            <Disc3 aria-hidden="true" strokeWidth={1} className="size-23 opacity-55" />
            {art && (
              <img
                key={art}
                src={art}
                alt=""
                className="absolute inset-0 size-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
                onError={(event) => {
                  event.currentTarget.hidden = true;
                }}
              />
            )}
            <span className="absolute inset-0 grid place-items-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              <span className="grid size-10 place-items-center rounded-full border border-white/20 bg-black/60 text-white backdrop-blur-sm">
                <Maximize2 aria-hidden="true" className="size-4" />
              </span>
            </span>
          </span>
          <span className="block border-t border-[var(--line)] px-3.5 py-3">
            <span className="block truncate text-[15px] leading-snug font-semibold tracking-tight text-[var(--text-primary)]">
              {track?.title ?? "No track selected"}
            </span>
            {track && (
              <>
                <span className="mt-0.5 block truncate text-xs text-[var(--text-muted)]">
                  {track.artist}
                </span>
                <span className="mono-tabular mt-2 block truncate text-[10.5px] text-[var(--accent)]">
                  {formatSpecShort(track.audio_spec)}
                </span>
              </>
            )}
          </span>
        </button>
      </section>

      <div className="flex min-h-0 flex-1 flex-col p-4 pt-3">
        <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Up next
            </span>
            {upcomingCount > 0 && (
              <span className="mono-tabular text-[11px] text-[var(--text-faint)]">
                {upcomingCount}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenQueue}
            className="group inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--accent)] cursor-pointer"
          >
            Queue
            <ArrowUpRight
              aria-hidden="true"
              className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            />
          </button>
        </div>

        {queuePreview.length === 0 ? (
          <p className="mt-2 text-xs text-[var(--text-muted)]">No upcoming tracks</p>
        ) : (
          <ul className="-mx-1.5 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-1.5">
            {queuePreview.map((item, index) => (
              <li key={`${item.id}-${start + index}`}>
                <button
                  type="button"
                  onClick={() => onPlayTrack(item.id)}
                  className="group flex w-full min-w-0 items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  <QueueArtwork track={item} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-[var(--text-primary)]">
                      {item.title}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-[var(--text-muted)]">
                      {item.artist}
                    </span>
                  </span>
                  <span className="mono-tabular shrink-0 text-[10.5px] text-[var(--text-muted)]">
                    {formatDuration(item.duration_ms)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}

function QueueArtwork({ track }: { track: Track }) {
  const art = artworkSrc(track.artwork_hash, track.artwork_uri);
  return (
    <span className="relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-md border border-[var(--line)] bg-[var(--cover-surface)]">
      <Disc3 aria-hidden="true" className="size-3.5 text-[var(--text-muted)]" />
      {art && (
        <img
          key={art}
          src={art}
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-cover"
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
        />
      )}
      <span className="absolute inset-0 grid place-items-center bg-black/55 opacity-0 transition-opacity group-hover:opacity-100">
        <Play aria-hidden="true" className="size-3 fill-current text-white" />
      </span>
    </span>
  );
}
