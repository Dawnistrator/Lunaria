import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Disc3, Power, Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { artworkSrc, cn, formatDuration, formatSpecShort } from "@/lib/utils";
import type { LyricLineDto, PlaybackSnapshotDto, TagEditPayload, Track } from "@/types/eclipse";

interface NowPlayingOverlayProps {
  open: boolean;
  track: Track | null;
  tracks: Track[];
  queueIds: string[];
  currentIndex: number | null;
  playback: PlaybackSnapshotDto;
  lyrics: LyricLineDto[];
  ambientGlowEnabled: boolean;
  onClose: () => void;
  onCloseToTray: () => void;
  onSeekMs: (ms: number) => void;
  onPlayTrack: (id: string) => void;
  onSaveTags: (payload: TagEditPayload) => Promise<void>;
}

export function NowPlayingOverlay({
  open,
  track,
  tracks,
  queueIds,
  currentIndex,
  playback,
  lyrics,
  ambientGlowEnabled,
  onClose,
  onCloseToTray,
  onSeekMs,
  onPlayTrack,
  onSaveTags,
}: NowPlayingOverlayProps) {
  const [form, setForm] = useState({
    title: "",
    artist: "",
    album: "",
    album_artist: "",
    track_number: "",
    disc_number: "",
    year: "",
    genre: "",
  });
  const [savingTags, setSavingTags] = useState(false);
  const [activeTab, setActiveTab] = useState("lyrics");
  const activeLyricRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const followLyricsAfter = useRef(0);

  useEffect(() => {
    if (!open) {
      setActiveTab("lyrics");
      followLyricsAfter.current = 0;
    } else {
      closeRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!track) return;
    setForm({
      title: track.title || "",
      artist: track.artist || "",
      album: track.album || "",
      album_artist: track.album_artist || "",
      track_number: track.track_number ? String(track.track_number) : "",
      disc_number: track.disc_number ? String(track.disc_number) : "",
      year: track.year ? String(track.year) : "",
      genre: track.genre || "",
    });
  }, [track]);

  const activeLyricIdx = React.useMemo(() => {
    let idx = -1;
    for (let i = 0; i < lyrics.length; i++) {
      if (lyrics[i].timestamp_ms <= playback.position_ms + 120) idx = i;
      else break;
    }
    return idx;
  }, [lyrics, playback.position_ms]);

  const hasDuetVoices = React.useMemo(
    () =>
      lyrics.some((l) => l.voice === "v1") &&
      lyrics.some((l) => l.voice === "v2"),
    [lyrics],
  );

  useEffect(() => {
    if (!open || activeTab !== "lyrics" || Date.now() < followLyricsAfter.current) return;
    activeLyricRef.current?.scrollIntoView({
      block: "center",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }, [activeLyricIdx, activeTab, lyrics, open]);

  const byId = React.useMemo(() => {
    const map = new Map<string, Track>();
    tracks.forEach((t) => map.set(t.id, t));
    return map;
  }, [tracks]);

  const art = track ? artworkSrc(track.artwork_hash, track.artwork_uri) : null;

  const handleTagSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!track) return;
    setSavingTags(true);
    try {
      await onSaveTags({
        track_id: track.id,
        title: form.title,
        artist: form.artist,
        album: form.album,
        album_artist: form.album_artist,
        track_number: form.track_number ? Number(form.track_number) : null,
        disc_number: form.disc_number ? Number(form.disc_number) : null,
        year: form.year ? Number(form.year) : null,
        genre: form.genre,
      });
    } finally {
      setSavingTags(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.section
          key="np-overlay"
          initial={{ opacity: 0, y: 24, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.985 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          aria-label="Now playing"
          className="fixed inset-0 z-40 isolate flex flex-col overflow-hidden pb-[calc(var(--player-height)+var(--player-inset))]"
          style={{ background: "var(--overlay-bg)" }}
        >
          {ambientGlowEnabled && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-[radial-gradient(ellipse_at_32%_28%,color-mix(in_oklab,var(--cover-color)_55%,var(--theme-base)),var(--theme-base)_90%)]">
              {art && <img src={art} alt="" className="listening-art-backdrop absolute inset-0 size-full object-cover" />}
              <div className="absolute inset-0 bg-[var(--theme-base)]/35" />
            </div>
          )}
          {/* Header */}
          <div data-tauri-drag-region className="flex h-14 shrink-0 items-center justify-between px-4">
            <Button ref={closeRef} type="button" variant="ghost" onClick={onClose} aria-label="Back to library">
              <ChevronDown aria-hidden="true" className="size-4" />
              Back (Esc)
            </Button>
            <Button type="button" variant="ghost" size="icon" onClick={onCloseToTray} aria-label="Send to tray" title="Send to tray">
              <Power aria-hidden="true" className="size-4" />
            </Button>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-[minmax(16rem,0.87fr)_minmax(0,1.13fr)] gap-[6vw] px-[5.6vw] pb-5">
            {/* Left Cover and Track Info */}
            <div className="flex min-h-0 min-w-0 flex-col justify-center">
              <div className="playing-cover relative grid aspect-square w-[min(100%,calc(100dvh-17rem))] max-w-[33rem] shrink-0 place-items-center overflow-hidden rounded-xl text-[var(--accent)] shadow-[0_16px_60px_#0009]">
                <Disc3 aria-hidden="true" strokeWidth={1.2} className="size-19 opacity-55" />
                {art ? (
                  <img
                    key={art}
                    src={art}
                    alt=""
                    className="absolute inset-0 size-full object-cover"
                    onError={(event) => { event.currentTarget.hidden = true; }}
                  />
                ) : null}
              </div>

              <h2 className="mt-4 truncate text-[clamp(1.25rem,2.15vw,1.75rem)] leading-tight font-extrabold tracking-tight text-[var(--text-primary)]">
                {track?.title ?? "No active track"}
              </h2>
              <p className="mt-1 truncate text-[clamp(0.875rem,1.2vw,1.0625rem)] text-[var(--text-muted)]">{track?.artist ?? ""}</p>
              {track && (
                <div className="mt-2 flex items-center gap-2">
                  <Badge variant="accent">{formatSpecShort(track.audio_spec)}</Badge>
                </div>
              )}

            </div>

            {/* Right Tabbed Drawer */}
            <div className="min-h-0 min-w-0">
              <Tabs value={activeTab} onValueChange={setActiveTab} className="flex h-full flex-col">
                <TabsList className="w-fit shrink-0 rounded-full border-[var(--line)] bg-black/35" aria-label="Now playing details">
                  <TabsTrigger value="lyrics">Lyrics</TabsTrigger>
                  <TabsTrigger value="signal">Signal Path</TabsTrigger>
                  <TabsTrigger value="tags">Edit Tags</TabsTrigger>
                  <TabsTrigger value="queue">Queue</TabsTrigger>
                </TabsList>

                <TabsContent
                  value="lyrics"
                  onWheel={() => { followLyricsAfter.current = Date.now() + 3200; }}
                  className={cn("min-h-0 flex-1 overflow-y-auto", lyrics.length > 0 && "lyrics-scroll")}
                >
                  {lyrics.length === 0 ? (
                    <p className="grid h-full min-h-36 place-items-center text-sm text-[var(--text-muted)]">
                      {track ? "No synced lyrics for this track" : "Select a song to view lyrics"}
                    </p>
                  ) : (
                    <div className="space-y-[clamp(1rem,3.5vh,2.75rem)] py-[12vh] pr-4">
                      {lyrics.map((line, i) => {
                        const active = i === activeLyricIdx;
                        const rightAligned = hasDuetVoices && line.voice === "v2";
                        const hasWords = Boolean(line.words && line.words.length > 0);
                        return (
                          <button
                            key={`${line.timestamp_ms}-${i}`}
                            type="button"
                            ref={active ? activeLyricRef : undefined}
                            aria-current={active ? "true" : undefined}
                            onClick={() => onSeekMs(line.timestamp_ms)}
                            className={cn(
                              "block w-full rounded-md px-1 py-1 leading-tight tracking-tight transition-colors duration-200 cursor-pointer",
                              rightAligned ? "text-right" : "text-left",
                              line.is_background
                                ? "text-[clamp(1.1rem,2.1vw,1.9rem)] font-semibold"
                                : "text-[clamp(1.45rem,3.1vw,3rem)] font-extrabold",
                              active
                                ? hasWords
                                  ? "text-white"
                                  : "text-white"
                                : "text-[var(--text-primary)]/55 hover:text-white",
                            )}
                          >
                            {active && hasWords
                              ? line.words!.map((word, wi) => {
                                  const sung = playback.position_ms + 80 >= word.start_ms;
                                  return (
                                    <span
                                      key={`${word.start_ms}-${wi}`}
                                      className={cn(
                                        "transition-colors duration-150",
                                        sung ? "text-white" : "text-white/40",
                                      )}
                                    >
                                      {word.text}
                                    </span>
                                  );
                                })
                              : line.text}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="signal" className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto">
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--card-bg)]/80 p-3 text-xs">
                    <div className="mono-tabular text-[10px] text-[var(--text-muted)]">SOURCE</div>
                    <div className="mono-tabular mt-0.5 text-[var(--text-primary)]">
                      {playback.signal_path.source_format_label}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--card-bg)]/80 p-3 text-xs">
                    <div className="mono-tabular text-[10px] text-[var(--text-muted)]">DECODER</div>
                    <div className="mono-tabular mt-0.5 text-[var(--text-primary)]">
                      {playback.signal_path.decoder_name}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--card-bg)]/80 p-3 text-xs">
                    <div className="mono-tabular text-[10px] text-[var(--text-muted)]">PIPELINE</div>
                    <div className="mono-tabular mt-1 space-y-0.5 text-[var(--text-primary)]/90">
                      {playback.signal_path.processing_chain.map((step, idx) => (
                        <div key={`${step}-${idx}`}>{step}</div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--card-bg)]/80 p-3 text-xs">
                    <div className="mono-tabular text-[10px] text-[var(--text-muted)]">HARDWARE ENDPOINT</div>
                    <div className="mono-tabular mt-0.5 text-[var(--text-primary)]">
                      {playback.signal_path.output_device_name} ·{" "}
                      {playback.signal_path.output_encoding_label} (
                      {playback.signal_path.output_sample_rate_hz} Hz)
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="tags" className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
                  {!track ? (
                    <p className="text-xs text-[var(--text-muted)]">Load a track to edit metadata tags.</p>
                  ) : (
                    <form onSubmit={handleTagSubmit} className="grid grid-cols-2 gap-2.5 text-xs">
                      <label className="col-span-2 space-y-1">
                        <span className="text-[11px] text-[var(--text-muted)]">Title</span>
                        <input
                          value={form.title}
                          onChange={(e) => setForm({ ...form, title: e.target.value })}
                          className="w-full rounded-lg border border-[var(--line)] bg-[var(--card-bg)]/80 px-2.5 py-1.5 text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[var(--text-muted)]">Artist</span>
                        <input
                          value={form.artist}
                          onChange={(e) => setForm({ ...form, artist: e.target.value })}
                          className="w-full rounded-lg border border-[var(--line)] bg-[var(--card-bg)]/80 px-2.5 py-1.5 text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[var(--text-muted)]">Album</span>
                        <input
                          value={form.album}
                          onChange={(e) => setForm({ ...form, album: e.target.value })}
                          className="w-full rounded-lg border border-[var(--line)] bg-[var(--card-bg)]/80 px-2.5 py-1.5 text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[var(--text-muted)]">Album Artist</span>
                        <input
                          value={form.album_artist}
                          onChange={(e) => setForm({ ...form, album_artist: e.target.value })}
                          className="w-full rounded-lg border border-[var(--line)] bg-[var(--card-bg)]/80 px-2.5 py-1.5 text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[var(--text-muted)]">Genre</span>
                        <input
                          value={form.genre}
                          onChange={(e) => setForm({ ...form, genre: e.target.value })}
                          className="w-full rounded-lg border border-[var(--line)] bg-[var(--card-bg)]/80 px-2.5 py-1.5 text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[var(--text-muted)]">Track #</span>
                        <input
                          type="number"
                          value={form.track_number}
                          onChange={(e) => setForm({ ...form, track_number: e.target.value })}
                          className="w-full rounded-lg border border-[var(--line)] bg-[var(--card-bg)]/80 px-2.5 py-1.5 text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[var(--text-muted)]">Year</span>
                        <input
                          type="number"
                          value={form.year}
                          onChange={(e) => setForm({ ...form, year: e.target.value })}
                          className="w-full rounded-lg border border-[var(--line)] bg-[var(--card-bg)]/80 px-2.5 py-1.5 text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      </label>
                      <div className="col-span-2 flex items-center justify-between pt-2">
                        <span className="text-[11px] text-[var(--text-muted)]">
                          Atomic Lofty write (File-Lock Handover safe while playing)
                        </span>
                        <Button type="submit" variant="default" disabled={savingTags}>
                          <Save className="h-3.5 w-3.5" />
                          {savingTags ? "Saving..." : "Save to File"}
                        </Button>
                      </div>
                    </form>
                  )}
                </TabsContent>

                <TabsContent value="queue" className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
                  <div className="space-y-1">
                    {queueIds.map((id, i) => {
                      const t = byId.get(id);
                      if (!t) return null;
                      return (
                        <button
                          key={`${id}-${i}`}
                          type="button"
                          onClick={() => onPlayTrack(id)}
                          className={cn(
                            "flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition cursor-pointer",
                            i === currentIndex
                              ? "bg-[var(--accent-fill)]/40 font-semibold text-white"
                              : "text-slate-300 hover:bg-white/[0.06]",
                          )}
                        >
                          <span className="truncate">
                            {i + 1}. {t.title} —{" "}
                            <span className="text-slate-400">{t.artist}</span>
                          </span>
                          <span className="mono-tabular text-[11px] text-slate-400">
                            {formatDuration(t.duration_ms)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </TabsContent>
              </Tabs>
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
