import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Disc3, FolderPlus, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { artworkSrc, cn } from "@/lib/utils";
import type { AlbumSummary, Track } from "@/types/eclipse";

interface HomeViewProps {
  albums: AlbumSummary[];
  tracks: Track[];
  currentTrackId: string | null;
  onOpenAlbum: (album: AlbumSummary) => void;
  onPlayList: (ids: string[], index: number) => void;
  onAddFolder: () => void;
  onOpenFiles: () => void;
}

export function HomeView({
  albums,
  tracks,
  currentTrackId,
  onOpenAlbum,
  onPlayList,
  onAddFolder,
  onOpenFiles,
}: HomeViewProps) {
  const shelfRef = useRef<HTMLDivElement>(null);
  const [albumScroll, setAlbumScroll] = useState({ back: false, forward: false });
  const visibleAlbums = useMemo(() => [...albums].sort((a, b) =>
    Number(Boolean(b.artwork_hash || b.artwork_uri)) - Number(Boolean(a.artwork_hash || a.artwork_uri)),
  ).slice(0, 24), [albums]);
  const songShelves = useMemo(() => {
    const recentTracks = tracks
      .filter((track) => track.last_played_at_ms > 0)
      .sort((a, b) => b.last_played_at_ms - a.last_played_at_ms)
      .slice(0, 6);
    const recentIds = new Set(recentTracks.map((track) => track.id));
    return [
      { label: "Listen again", songs: recentTracks },
      { label: "From your library", songs: tracks.filter((track) => !recentIds.has(track.id)).slice(0, 12) },
    ];
  }, [tracks]);

  function updateAlbumScroll() {
    const shelf = shelfRef.current;
    if (shelf) {
      const next = {
        back: shelf.scrollLeft > 1,
        forward: shelf.scrollWidth - shelf.clientWidth - shelf.scrollLeft > 1,
      };
      setAlbumScroll((previous) =>
        previous.back === next.back && previous.forward === next.forward ? previous : next,
      );
    }
  }

  useEffect(() => {
    const shelf = shelfRef.current;
    if (!shelf) return;
    updateAlbumScroll();
    const observer = new ResizeObserver(updateAlbumScroll);
    observer.observe(shelf);
    return () => observer.disconnect();
  }, [visibleAlbums.length]);

  const scrollAlbums = (direction: number) => {
    const shelf = shelfRef.current;
    if (shelf) {
      shelf.scrollBy({
        left: direction * shelf.clientWidth * 0.85,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
    }
  };

  const shelfMask =
    albumScroll.back && albumScroll.forward
      ? "linear-gradient(to right, transparent, black 28px, black calc(100% - 36px), transparent)"
      : albumScroll.forward
        ? "linear-gradient(to right, black 0%, black calc(100% - 36px), transparent)"
        : albumScroll.back
          ? "linear-gradient(to right, transparent, black 28px, black 100%)"
          : undefined;

  if (tracks.length === 0) {
    return (
      <section className="flex min-h-72 flex-col items-start justify-center gap-4 px-3 pt-5">
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.03em] text-[var(--text-primary)]">Start your library</h1>
        <p className="text-sm text-[var(--text-muted)]">Add a folder or open audio files to listen.</p>
        <div className="flex gap-2">
          <Button type="button" variant="default" onClick={onAddFolder}>
            <FolderPlus aria-hidden="true" className="size-4" />
            Add music folder
          </Button>
          <Button type="button" onClick={onOpenFiles}>Open audio files</Button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-8 pt-5 pb-4">
      <h1 className="sr-only">Home</h1>
      {albums.length > 0 && (
        <section aria-labelledby="home-albums">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="home-albums" className="text-[1.4rem] leading-tight font-bold tracking-[-0.025em] text-[var(--text-primary)]">Albums</h2>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Previous albums"
                disabled={!albumScroll.back}
                onClick={() => scrollAlbums(-1)}
                className="border border-[var(--line)] bg-white/[0.03] hover:bg-white/[0.08]"
              >
                <ChevronLeft aria-hidden="true" className="size-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="More albums"
                disabled={!albumScroll.forward}
                onClick={() => scrollAlbums(1)}
                className="border border-[var(--line)] bg-white/[0.03] hover:bg-white/[0.08]"
              >
                <ChevronRight aria-hidden="true" className="size-4" />
              </Button>
            </div>
          </div>
          <div
            ref={shelfRef}
            onScroll={updateAlbumScroll}
            style={shelfMask ? { maskImage: shelfMask, WebkitMaskImage: shelfMask } : undefined}
            className="flex snap-x gap-4 overflow-x-auto px-0.5 pt-0.5 pb-3 [scrollbar-width:none]"
          >
            {visibleAlbums.map((album) => {
              const art = artworkSrc(album.artwork_hash, album.artwork_uri);
              return (
                <button
                  key={album.id}
                  type="button"
                  onClick={() => onOpenAlbum(album)}
                  aria-label={`Open album ${album.title}`}
                  className="group w-[clamp(8rem,14vw,11rem)] shrink-0 snap-start rounded-lg text-left cursor-pointer"
                >
                  <span className="playing-cover relative grid aspect-square w-full place-items-center overflow-hidden rounded-lg border border-[var(--line)] transition-colors group-hover:border-[var(--accent)]/60">
                    <Disc3 aria-hidden="true" strokeWidth={1.2} className="size-11 text-[var(--text-muted)]" />
                    {art && (
                      <img
                        key={art}
                        src={art}
                        alt=""
                        loading="lazy"
                        className="absolute inset-0 size-full object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105"
                        onError={(event) => { event.currentTarget.hidden = true; }}
                      />
                    )}
                  </span>
                  <span className="mt-2 block truncate text-sm font-semibold text-[var(--text-primary)]">{album.title}</span>
                  <span className="block truncate text-xs text-[var(--text-muted)]">{album.artist}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {songShelves.map(({ label, songs }, shelfIndex) => songs.length > 0 && (
        <section key={label} aria-labelledby={`home-songs-${shelfIndex}`}>
          <h2 id={`home-songs-${shelfIndex}`} className="mb-3 text-[1.4rem] leading-tight font-bold tracking-[-0.025em] text-[var(--text-primary)]">
            {label}
          </h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 min-[1240px]:grid-cols-3">
            {songs.map((track, index) => {
              const art = artworkSrc(track.artwork_hash, track.artwork_uri);
              const active = track.id === currentTrackId;
              return (
                <button
                  key={track.id}
                  type="button"
                  aria-label={`Play ${track.title} by ${track.artist}`}
                  aria-current={active ? "true" : undefined}
                  onClick={() => onPlayList(songs.map((item) => item.id), index)}
                  className={cn(
                    "group flex min-w-0 items-center gap-3 rounded-lg p-2 text-left transition-colors cursor-pointer",
                    active ? "bg-[var(--active-surface)] ring-1 ring-[var(--accent)]/30" : "hover:bg-[var(--surface-hover)]",
                  )}
                >
                  <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-md border border-[var(--line)] bg-[var(--cover-surface)]">
                    <Disc3 aria-hidden="true" className="size-4 text-[var(--text-muted)]" />
                    {art && <img src={art} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />}
                    <span className="absolute inset-0 grid place-items-center bg-black/50 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                      <Play aria-hidden="true" className="size-4 fill-current text-white" />
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span className={cn("block truncate text-sm font-semibold", active ? "text-[var(--accent)]" : "text-[var(--text-primary)]")}>{track.title}</span>
                    <span className="block truncate text-xs text-[var(--text-muted)]">{track.artist}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
