import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowDown, ArrowLeft, ArrowUp, AudioLines, Disc3, FolderPlus, Heart, Music, Play, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { artworkSrc, cn, formatDuration, formatSpecShort, isHiResSpec } from "@/lib/utils";
import type { AlbumSummary, ArtistSummary, SmartPlaylistCard, Track, TrackRowDensity } from "@/types/eclipse";

interface LibraryViewProps {
  tracks: Track[];
  totalTracks: number;
  albums: AlbumSummary[];
  openAlbum: AlbumSummary | null;
  artists: ArtistSummary[];
  smartPlaylists: SmartPlaylistCard[];
  currentTrackId: string | null;
  isPlaying: boolean;
  scanning: boolean;
  rowDensity: TrackRowDensity;
  activeFilter: string;
  onFilterChange: (filter: string) => void;
  onPlayList: (trackIds: string[], startIndex: number) => void;
  onToggleFavorite: (trackId: string) => void;
  onAddFolder: () => void;
  onOpenFiles: () => void;
}

const TRACK_FILTERS = [
  { id: "all", label: "All tracks" },
  { id: "hires", label: "Hi-Res" },
  { id: "lossless", label: "Lossless" },
  { id: "flac", label: "FLAC" },
  { id: "favorites", label: "Favorites" },
];

type TrackSortField = "title" | "album" | "format" | "time";
type TrackSortDirection = "ascending" | "descending";

const TRACK_SORT_LABELS: Record<TrackSortField, string> = {
  title: "Title",
  album: "Album",
  format: "Format",
  time: "Time",
};
const TRACK_SORT_COLLATOR = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

function sortTracks(
  tracks: Track[],
  field: TrackSortField,
  direction: TrackSortDirection,
): Track[] {
  return tracks
    .map((track, index) => ({ track, index }))
    .sort((left, right) => {
      const comparison = field === "time"
        ? left.track.duration_ms - right.track.duration_ms
        : TRACK_SORT_COLLATOR.compare(
            field === "format"
              ? formatSpecShort(left.track.audio_spec)
              : left.track[field],
            field === "format"
              ? formatSpecShort(right.track.audio_spec)
              : right.track[field],
          );
      if (comparison === 0) return left.index - right.index;
      return direction === "ascending" ? comparison : -comparison;
    })
    .map(({ track }) => track);
}

export function LibraryView({
  tracks,
  totalTracks,
  albums,
  openAlbum,
  artists,
  smartPlaylists,
  currentTrackId,
  isPlaying,
  scanning,
  rowDensity,
  activeFilter,
  onFilterChange,
  onPlayList,
  onToggleFavorite,
  onAddFolder,
  onOpenFiles,
}: LibraryViewProps) {
  const compact = rowDensity === "compact";
  const [sortField, setSortField] = useState<TrackSortField>("title");
  const [sortDirection, setSortDirection] = useState<TrackSortDirection>("ascending");
  const [subtab, setSubtab] = useState<"songs" | "albums" | "artists" | "smart">(openAlbum ? "albums" : "songs");
  const [drilldown, setDrilldown] = useState<{
    kind: "album" | "artist" | "smart";
    label: string;
    trackIds?: string[];
    albumId?: string;
    artistName?: string;
  } | null>(() => openAlbum && { kind: "album", label: openAlbum.title, albumId: openAlbum.id });

  const displayedTracks = React.useMemo(() => {
    if (!drilldown) return tracks;
    if (drilldown.kind === "album") {
      return tracks.filter((t) => t.album_id === drilldown.albumId);
    }
    if (drilldown.kind === "artist") {
      return tracks.filter(
        (t) => t.artist.toLowerCase() === (drilldown.artistName ?? "").toLowerCase(),
      );
    }
    const idSet = new Set(drilldown.trackIds ?? []);
    return tracks.filter((t) => idSet.has(t.id));
  }, [tracks, drilldown]);

  const sortedTracks = React.useMemo(
    () => sortTracks(tracks, sortField, sortDirection),
    [tracks, sortField, sortDirection],
  );
  const sortedDisplayedTracks = React.useMemo(
    () => sortTracks(displayedTracks, sortField, sortDirection),
    [displayedTracks, sortField, sortDirection],
  );

  const selectSortField = (field: TrackSortField) => {
    if (sortField === field) {
      setSortDirection((current) => current === "ascending" ? "descending" : "ascending");
      return;
    }
    setSortField(field);
    setSortDirection("ascending");
  };

  const renderTrackList = (list: Track[], emptyTitle: string) => {
    if (list.length === 0) {
      return (
        <div className="glass-card mt-4 flex flex-col items-center justify-center gap-3 rounded-xl p-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--line)] bg-white/[0.04] text-slate-400">
            <Music className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-100">{emptyTitle}</p>
            {totalTracks === 0 && (
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Add a local music folder or drop audio files into the window.
              </p>
            )}
          </div>
          {totalTracks === 0 && (
            <div className="mt-1 flex gap-2">
              <Button variant="default" onClick={onAddFolder}>
                <FolderPlus className="h-3.5 w-3.5" />
                Add folder
              </Button>
              <Button variant="glass" onClick={onOpenFiles}>Open files</Button>
            </div>
          )}
        </div>
      );
    }

    const orderedIds = list.map((t) => t.id);

    return (
      <div className="space-y-0.5">
        <div role="group" aria-label="Sort songs by column" className="library-track-grid library-track-header mb-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
          <span className="text-center">#</span>
          {(["title", "album", "format", "time"] as const).map((field) => {
            const active = sortField === field;
            const label = TRACK_SORT_LABELS[field];
            const SortIcon = sortDirection === "ascending" ? ArrowUp : ArrowDown;
            return (
              <span
                key={field}
                className={cn(
                  field === "album" && "library-track-album",
                  field === "format" && "library-track-format",
                  field === "time" && "text-right",
                )}
              >
                <button
                  type="button"
                  aria-pressed={active}
                  aria-label={`Sort by ${label}${active ? `, ${sortDirection}` : ""}`}
                  onClick={() => selectSortField(field)}
                  className={cn(
                    "inline-flex min-h-8 items-center gap-1 rounded px-1 text-inherit transition-colors hover:text-[var(--text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)] cursor-pointer",
                    field === "time" && "justify-end",
                  )}
                >
                  {label}
                  {active && <SortIcon aria-hidden="true" className="size-3" />}
                </button>
              </span>
            );
          })}
          <span />
        </div>
        {list.map((track, idx) => {
          const active = track.id === currentTrackId;
          const art = artworkSrc(track.artwork_hash, track.artwork_uri);
          const hiRes = isHiResSpec(track.audio_spec);
          return (
            <div
              key={track.id}
              data-current={active}
              className={cn(
                "library-track-grid library-track-row group transition-colors",
                active
                  ? "bg-[var(--active-surface)]"
                  : "hover:bg-[var(--surface-hover)]",
              )}
            >
              <button
                type="button"
                aria-label={`Play ${track.title} by ${track.artist}`}
                aria-current={active ? "true" : undefined}
                onClick={() => onPlayList(orderedIds, idx)}
                className={cn(
                  "library-track-play rounded-md text-left cursor-pointer",
                  compact ? "min-h-[40px] py-0.5" : "min-h-[52px] py-1",
                )}
              >
                <span className="mono-tabular grid place-items-center text-[11px] text-[var(--text-muted)]">
                  {active && isPlaying ? (
                    <AudioLines aria-hidden="true" className="size-3.5 text-[var(--accent)]" />
                  ) : (
                    <>
                      <span className="group-hover:hidden">{idx + 1}</span>
                      <Play aria-hidden="true" className="hidden size-3.5 fill-current text-[var(--accent)] group-hover:block" />
                    </>
                  )}
                </span>
                <span className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      "grid shrink-0 place-items-center overflow-hidden border border-[var(--line)] bg-[var(--cover-surface)]",
                      compact ? "size-7 rounded" : "size-9 rounded-md",
                    )}
                  >
                    {art ? (
                      <img src={art} alt="" className="size-full object-cover" loading="lazy" />
                    ) : (
                      <Disc3 aria-hidden="true" className={cn("text-[var(--text-muted)]", compact ? "size-3.5" : "size-4")} />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={cn(
                        "block truncate font-semibold",
                        compact ? "text-[13px] leading-4" : "text-sm leading-5",
                        active && "text-[var(--accent)]",
                      )}
                    >
                      {track.title}
                    </span>
                    <span
                      className={cn(
                        "block truncate text-[var(--text-muted)]",
                        compact ? "text-[11px] leading-3.5" : "text-xs leading-4",
                      )}
                    >
                      {track.artist}
                    </span>
                  </span>
                </span>
                <span className="library-track-album truncate text-xs text-[var(--text-muted)]">{track.album}</span>
                <span className="library-track-format min-w-0">
                  <Badge variant={hiRes ? "hires" : "default"} className="whitespace-nowrap">
                    {formatSpecShort(track.audio_spec)}
                  </Badge>
                </span>
                <span className={cn("mono-tabular text-right text-[11px]", active ? "text-[var(--accent)]" : "text-[var(--text-muted)]")}>
                  {formatDuration(track.duration_ms)}
                </span>
              </button>

              <button
                type="button"
                aria-label={`Favorite ${track.title}`}
                aria-pressed={track.is_favorite}
                onClick={() => onToggleFavorite(track.id)}
                className={cn(
                  "inline-flex size-8 items-center justify-center justify-self-center rounded-lg transition hover:bg-white/10 cursor-pointer",
                  track.is_favorite ? "text-[var(--accent)]" : "text-[var(--text-muted)]",
                )}
              >
                <Heart
                  className="h-3.5 w-3.5"
                  fill={track.is_favorite ? "currentColor" : "none"}
                />
              </button>

            </div>
          );
        })}
      </div>
    );
  };

  return (
    <Tabs
      className="pt-5"
      value={subtab}
      onValueChange={(value) => {
        setSubtab(value as typeof subtab);
        setDrilldown(null);
      }}
    >
      <div className="mb-4">
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.03em] text-[var(--text-primary)]">Library</h1>
        <p className="mt-1 text-[13px] text-[var(--text-muted)]">
          {totalTracks} {totalTracks === 1 ? "track" : "tracks"} · {albums.length}{" "}
          {albums.length === 1 ? "album" : "albums"}
          {scanning && " · Scanning folders…"}
        </p>
      </div>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[var(--line)]">
        <TabsList aria-label="Library views" className="flex justify-start gap-5 rounded-none border-0 bg-transparent p-0">
          <TabsTrigger value="songs" className="library-tab">Songs</TabsTrigger>
          <TabsTrigger value="albums" className="library-tab">Albums</TabsTrigger>
          <TabsTrigger value="artists" className="library-tab">Artists</TabsTrigger>
          <TabsTrigger value="smart" className="library-tab">Smart lists</TabsTrigger>
        </TabsList>
        {(subtab === "songs" || drilldown) && (
          <div className="flex flex-wrap items-center gap-1 pb-1.5" role="group" aria-label="Track filters">
            {TRACK_FILTERS.map((filter) => (
              <button
                key={filter.id}
                type="button"
                aria-pressed={activeFilter === filter.id}
                onClick={() => onFilterChange(filter.id)}
                className="h-7 rounded-full border border-transparent px-3 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] aria-pressed:border-[var(--accent)]/30 aria-pressed:bg-[var(--active-surface)] aria-pressed:text-[var(--accent)] cursor-pointer"
              >
                {filter.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <TabsContent value={subtab} className={cn(subtab === "songs" && !drilldown ? "pt-0" : drilldown ? "pt-2" : "pt-3")}>
        {drilldown ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <Button variant="glass" size="sm" onClick={() => setDrilldown(null)}>
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </Button>
              <span className="text-sm font-semibold text-white">{drilldown.label}</span>
            </div>
            {renderTrackList(sortedDisplayedTracks, "No tracks in this view.")}
          </div>
        ) : subtab === "albums" ? (
          albums.length === 0 ? (
            renderTrackList([], "No albums indexed yet")
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {albums.map((alb) => {
                const art = artworkSrc(alb.artwork_hash, alb.artwork_uri);
                return (
                  <motion.button
                    key={alb.id}
                    type="button"
                    whileHover={{ y: -2 }}
                    onClick={() =>
                      setDrilldown({ kind: "album", label: alb.title, albumId: alb.id })
                    }
                    className="flex flex-col gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--card-bg)]/80 p-3 text-left transition-colors hover:border-[var(--accent)]/35 hover:bg-[var(--card-bg)] cursor-pointer"
                  >
                    <div className="relative aspect-square w-full overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--cover-surface)]">
                      {art ? (
                        <img src={art} alt="" className="h-full w-full object-cover" loading="lazy" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-slate-500">
                          <Disc3 className="h-10 w-10" />
                        </div>
                      )}
                      {alb.has_hi_res && (
                        <span className="mono-tabular absolute right-2 top-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-200 backdrop-blur-md">
                          HI-RES
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-slate-100">
                        {alb.title}
                      </div>
                      <div className="truncate text-[11.5px] text-slate-400">
                        {alb.artist} · {alb.track_count} tracks
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )
        ) : subtab === "artists" ? (
          artists.length === 0 ? (
            renderTrackList([], "No artists indexed yet")
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {artists.map((artItem) => {
                const art = artworkSrc(artItem.artwork_hash, artItem.artwork_uri);
                return (
                  <motion.button
                    key={artItem.name}
                    type="button"
                    whileHover={{ y: -2 }}
                    onClick={() =>
                      setDrilldown({
                        kind: "artist",
                        label: artItem.name,
                        artistName: artItem.name,
                      })
                    }
                    className="flex flex-col items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--card-bg)]/80 p-4 text-center transition-colors hover:border-[var(--accent)]/35 hover:bg-[var(--card-bg)] cursor-pointer"
                  >
                    <div className="aspect-square w-24 overflow-hidden rounded-full border border-[var(--line)] bg-[var(--cover-surface)]">
                      {art ? (
                        <img src={art} alt="" className="h-full w-full object-cover" loading="lazy" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-slate-500">
                          <Music className="h-8 w-8" />
                        </div>
                      )}
                    </div>
                    <div className="w-full min-w-0">
                      <div className="truncate text-[13px] font-medium text-slate-100">
                        {artItem.name}
                      </div>
                      <div className="mono-tabular text-[11px] text-slate-400">
                        {artItem.album_count} albums · {artItem.track_count} tracks
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )
        ) : subtab === "smart" ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {smartPlaylists.map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() =>
                  setDrilldown({
                    kind: "smart",
                    label: sp.title,
                    trackIds: sp.track_ids,
                  })
                }
                className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--card-bg)]/80 p-4 text-left transition-colors hover:border-[var(--accent)]/35 hover:bg-[var(--card-bg)] cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-white">{sp.title}</div>
                    <div className="mt-1 text-xs text-slate-400">{sp.subtitle}</div>
                  </div>
                  <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                </div>
                <div className="mono-tabular text-[11px] text-[var(--accent)]">
                  {sp.track_count} {sp.track_count === 1 ? "track" : "tracks"}
                </div>
              </button>
            ))}
          </div>
        ) : (
          renderTrackList(
            sortedTracks,
            scanning ? "Scanning local folders…" : totalTracks ? "No tracks match this view" : "No local music tracks found",
          )
        )}
      </TabsContent>
    </Tabs>
  );
}
