import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";
import { EqualizerView } from "@/components/EqualizerView";
import { FoldersView } from "@/components/FoldersView";
import { HomeView } from "@/components/HomeView";
import { LibraryView } from "@/components/LibraryView";
import { NowPlayingOverlay } from "@/components/NowPlayingOverlay";
import { PlaybackDock } from "@/components/PlaybackDock";
import { PlayingPanel } from "@/components/PlayingPanel";
import { QueueView } from "@/components/QueueView";
import { SettingsView } from "@/components/SettingsView";
import { Sidebar, type NavView } from "@/components/Sidebar";
import { Titlebar } from "@/components/Titlebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { api, onFullState, onTick } from "@/lib/tauri";
import { artworkSrc, cn, isHiResSpec } from "@/lib/utils";
import type {
  AlbumSummary,
  EqualizerSettings,
  FullStateDto,
  LyricLineDto,
  Track,
  UpdateSettingsPayload,
} from "@/types/eclipse";

interface Destination {
  view: NavView;
  album: AlbumSummary | null;
}

export function App() {
  const [state, setState] = useState<FullStateDto | null>(null);
  const [navigation, setNavigation] = useState<{ history: Destination[]; index: number }>({
    history: [{ view: "home", album: null }],
    index: 0,
  });
  const { view: activeView, album: openAlbum } = navigation.history[navigation.index]!;
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => window.innerWidth < 1040);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFilter, setSearchFilter] = useState("all");
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [lyrics, setLyrics] = useState<LyricLineDto[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [dismissedPlaybackError, setDismissedPlaybackError] = useState<string | null>(null);
  const [isUpdatingAudioOutput, setIsUpdatingAudioOutput] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const eqTimerRef = useRef<number | null>(null);
  const didApplyInitialViewRef = useRef(false);

  const navigate = useCallback((view: NavView, album: AlbumSummary | null = null) => {
    setNavigation((previous) => {
      const current = previous.history[previous.index];
      if (current?.view === view && current.album?.id === album?.id) return previous;
      return {
        history: [...previous.history.slice(0, previous.index + 1), { view, album }],
        index: previous.index + 1,
      };
    });
  }, []);

  const moveInHistory = (direction: -1 | 1) => {
    setNavigation((previous) => ({
      ...previous,
      index: Math.max(0, Math.min(previous.history.length - 1, previous.index + direction)),
    }));
  };

  useEffect(() => {
    let mounted = true;
    void api.getFullState().then((s) => {
      if (!mounted) return;
      setState(s);
      if (!didApplyInitialViewRef.current) {
        didApplyInitialViewRef.current = true;
        if (s.settings.default_start_view === "library") {
          setNavigation({ history: [{ view: "library", album: null }], index: 0 });
        }
      }
    }).catch((err) => {
      if (mounted) setErrorBanner(String(err));
    });

    const unlistenStatePromise = onFullState((next) => {
      if (mounted) setState(next);
    });

    const unlistenTickPromise = onTick((tick) => {
      if (!mounted) return;
      setState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          playback: {
            ...prev.playback,
            is_playing: tick.is_playing,
            position_ms: tick.position_ms,
            duration_ms: tick.duration_ms,
            status: tick.status,
          },
          host: {
            ...prev.host,
            host_memory_mb: tick.host_memory_mb,
            webview_pid: tick.webview_pid,
            discord_status_label: tick.discord_status_label,
            discord_cover_art_status: tick.discord_cover_art_status,
            stream_overlay_status: tick.stream_overlay_status,
          },
        };
      });
    });

    return () => {
      mounted = false;
      void unlistenStatePromise.then((u) => u());
      void unlistenTickPromise.then((u) => u());
      if (eqTimerRef.current !== null) window.clearTimeout(eqTimerRef.current);
    };
  }, []);

  // Load synced lyrics whenever active track changes
  const activeTrackId = state?.current_track?.id ?? null;
  useEffect(() => {
    if (activeTrackId === null) {
      setLyrics([]);
      return;
    }
    let alive = true;
    void api.getLyrics(activeTrackId).then((lines) => {
      if (alive) setLyrics(lines);
    }).catch(() => {
      if (alive) setLyrics([]);
    });
    return () => {
      alive = false;
    };
  }, [activeTrackId]);

  // Apply album color or chosen fallback accent to the window, including controls rendered in portals.
  const seed = state?.current_track?.seed_color_argb;
  const ambientGlowEnabled = state?.settings.ambient_glow_enabled ?? state?.ambient_glow_enabled ?? true;
  const fallbackAccentHex = state?.settings.fallback_accent_hex ?? "#827c8c";
  const art = artworkSrc(state?.current_track?.artwork_hash, state?.current_track?.artwork_uri);
  useEffect(() => {
    const root = document.documentElement;
    if (ambientGlowEnabled && seed != null) {
      root.style.setProperty("--cover-color", `#${(seed & 0xffffff).toString(16).padStart(6, "0")}`);
    } else {
      root.style.setProperty("--cover-color", fallbackAccentHex);
    }
  }, [ambientGlowEnabled, fallbackAccentHex, seed]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      const inInput = target?.closest("input, textarea, select, [contenteditable=true], [role=slider]");

      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setNowPlayingOpen(false);
        requestAnimationFrame(() => searchInputRef.current?.focus());
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        void api.openFilesDialog().then(setState);
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === "e") {
        e.preventDefault();
        setNowPlayingOpen(false);
        navigate("equalizer");
        return;
      }
      if (e.key === "Escape" && nowPlayingOpen) {
        setNowPlayingOpen(false);
        return;
      }
      if (inInput) return;

      if (e.code === "Space" && !target?.closest("button")) {
        e.preventDefault();
        void api.togglePlay().then(setState);
      } else if (e.key === "ArrowRight" && state) {
        e.preventDefault();
        void api.seekMs(state.playback.position_ms + 5000).then(setState);
      } else if (e.key === "ArrowLeft" && state) {
        e.preventDefault();
        void api.seekMs(Math.max(0, state.playback.position_ms - 5000)).then(setState);
      } else if (e.key.toLowerCase() === "m") {
        void api.toggleMute().then(setState);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate, nowPlayingOpen, state]);

  const allTracks = state?.tracks ?? [];
  const minDurationMs = (state?.settings.min_track_duration_sec ?? 0) * 1000;

  const visibleTracks: Track[] = useMemo(
    () => (minDurationMs > 0 ? allTracks.filter((t) => t.duration_ms >= minDurationMs) : allTracks),
    [allTracks, minDurationMs],
  );
  const hiddenShortTracksCount = allTracks.length - visibleTracks.length;

  const visibleTrackIdSet = useMemo(
    () => new Set(visibleTracks.map((t) => t.id)),
    [visibleTracks],
  );

  const visibleAlbums = useMemo(() => {
    const all = state?.albums ?? [];
    if (minDurationMs <= 0) return all;
    const albumCounts = new Map<string, number>();
    for (const t of visibleTracks) {
      albumCounts.set(t.album_id, (albumCounts.get(t.album_id) ?? 0) + 1);
    }
    return all
      .filter((a) => albumCounts.has(a.id))
      .map((a) => ({ ...a, track_count: albumCounts.get(a.id)! }));
  }, [state?.albums, visibleTracks, minDurationMs]);

  const visibleArtists = useMemo(() => {
    const all = state?.artists ?? [];
    if (minDurationMs <= 0) return all;
    const artistStats = new Map<string, { albums: Set<string>; count: number }>();
    for (const t of visibleTracks) {
      const key = t.artist.toLowerCase();
      let entry = artistStats.get(key);
      if (!entry) {
        entry = { albums: new Set(), count: 0 };
        artistStats.set(key, entry);
      }
      entry.albums.add(t.album_id);
      entry.count += 1;
    }
    return all
      .filter((a) => artistStats.has(a.name.toLowerCase()))
      .map((a) => {
        const stats = artistStats.get(a.name.toLowerCase())!;
        return { ...a, album_count: stats.albums.size, track_count: stats.count };
      });
  }, [state?.artists, visibleTracks, minDurationMs]);

  const visibleSmartPlaylists = useMemo(() => {
    const all = state?.smart_playlists ?? [];
    if (minDurationMs <= 0) return all;
    return all.map((sp) => {
      const ids = sp.track_ids.filter((id) => visibleTrackIdSet.has(id));
      return { ...sp, track_ids: ids, track_count: ids.length };
    });
  }, [state?.smart_playlists, visibleTrackIdSet, minDurationMs]);

  const filteredTracks: Track[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleTracks.filter((t) => {
      if (searchFilter === "hires" && !isHiResSpec(t.audio_spec)) return false;
      if (searchFilter === "lossless" && !t.audio_spec.is_lossless) return false;
      if (searchFilter === "flac" && t.audio_spec.codec.toLowerCase() !== "flac") return false;
      if (searchFilter === "favorites" && !t.is_favorite) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q) ||
        t.audio_spec.codec.toLowerCase().includes(q)
      );
    });
  }, [visibleTracks, searchQuery, searchFilter]);

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    if (q.trim() && (activeView !== "library" || openAlbum)) navigate("library");
  };

  useEffect(() => {
    mainRef.current?.scrollTo(0, 0);
  }, [activeView, openAlbum?.id]);

  const playTrackList = (ids: string[], index: number) => {
    void api.playTrackList(ids, index).then((next) => {
      setErrorBanner(null);
      setState(next);
    }).catch((error) => setErrorBanner(String(error)));
  };

  const playTrackById = (trackId: string) => {
    void api.playTrack(trackId).then((next) => {
      setErrorBanner(null);
      setState(next);
    }).catch((error) => setErrorBanner(String(error)));
  };

  const handleUpdateEq = (nextEq: EqualizerSettings) => {
    setState((prev) => (prev ? { ...prev, equalizer: nextEq } : prev));
    if (eqTimerRef.current !== null) window.clearTimeout(eqTimerRef.current);
    eqTimerRef.current = window.setTimeout(() => {
      void api.setEqualizer(nextEq).then(setState);
    }, 35);
  };

  const updateAudioOutput = async (request: () => Promise<FullStateDto>) => {
    setIsUpdatingAudioOutput(true);
    setErrorBanner(null);
    try {
      setState(await request());
    } catch (error) {
      setErrorBanner(String(error));
    } finally {
      setIsUpdatingAudioOutput(false);
    }
  };

  const handleOutputDeviceChange = (id: string | null) => {
    void updateAudioOutput(() => api.setOutputDevice(id));
  };

  const handleUpdateSettings = (patch: UpdateSettingsPayload) => {
    void api
      .updateSettings(patch)
      .then((next) => {
        setErrorBanner(null);
        setState(next);
      })
      .catch((err) => setErrorBanner(String(err)));
  };

  const rawPlaybackError = state?.playback.error_message ?? null;
  useEffect(() => {
    setDismissedPlaybackError(null);
  }, [rawPlaybackError]);

  const activePlaybackError =
    rawPlaybackError && rawPlaybackError !== dismissedPlaybackError ? rawPlaybackError : null;
  const statusBanner = state?.status_banner ?? null;
  const bannerText = errorBanner || activePlaybackError || statusBanner;
  const isErrorBanner = Boolean(
    errorBanner ||
      activePlaybackError ||
      (statusBanner && /^(Scan failed:|Skipped )/i.test(statusBanner)),
  );
  const isProgressBanner = Boolean(
    !isErrorBanner &&
      statusBanner &&
      (state?.scanning || statusBanner.endsWith("...")),
  );

  useEffect(() => {
    if (!statusBanner || isErrorBanner || isProgressBanner || errorBanner || activePlaybackError) {
      return;
    }
    const timer = window.setTimeout(() => {
      setState((prev) =>
        prev && prev.status_banner === statusBanner
          ? { ...prev, status_banner: null }
          : prev,
      );
      void api.clearStatusBanner().then(setState).catch(() => {});
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [statusBanner, isErrorBanner, isProgressBanner, errorBanner, activePlaybackError]);

  const handleDismissBanner = () => {
    if (errorBanner) {
      setErrorBanner(null);
    } else if (activePlaybackError) {
      setDismissedPlaybackError(activePlaybackError);
    } else if (statusBanner) {
      setState((prev) => (prev ? { ...prev, status_banner: null } : prev));
      void api.clearStatusBanner().then(setState).catch(() => {});
    }
  };

  if (!state) {
    return (
      <div className="glass-shell flex h-full w-full items-center justify-center rounded-xl border border-white/10 text-xs text-slate-300">
        {errorBanner ? `Init error: ${errorBanner}` : "Loading Lunaria Eclipse..."}
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={280}>
      <div
        data-sidebar-collapsed={sidebarCollapsed}
        className="glass-shell relative flex h-full w-full flex-col overflow-hidden text-[var(--text-primary)]"
      >
        <div className="relative flex h-full w-full flex-col overflow-hidden">
          <div inert={nowPlayingOpen}>
            <Titlebar
              searchQuery={searchQuery}
              onSearchChange={handleSearchChange}
              searchInputRef={searchInputRef}
              sidebarCollapsed={sidebarCollapsed}
              onToggleSidebar={() => setSidebarCollapsed((collapsed) => !collapsed)}
              canGoBack={navigation.index > 0}
              canGoForward={navigation.index < navigation.history.length - 1}
              onGoBack={() => moveInHistory(-1)}
              onGoForward={() => moveInHistory(1)}
              scanning={state.scanning}
              minimizeToTray={state.settings.minimize_to_tray}
              onRescan={() => void api.rescanLibrary().then(setState)}
              onCloseToTray={() => void api.closeToTray()}
              onCloseWindow={() =>
                void (state.settings.minimize_to_tray ? api.closeToTray() : api.quitApp())
              }
            />
          </div>

          <div inert={nowPlayingOpen} className="flex min-h-0 flex-1">
            <Sidebar
              activeView={activeView}
              collapsed={sidebarCollapsed}
              onSelectView={navigate}
              trackCount={visibleTracks.length}
              folderCount={state.watched_folders.length}
              queueCount={state.queue_ids.length}
              onAddFolder={() => void api.addFolderDialog().then(setState)}
              onOpenFiles={() => void api.openFilesDialog().then(setState)}
            />

            <div className="main-stage relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--shell-bg)]">
              {ambientGlowEnabled && (
                <div aria-hidden="true" className="app-ambient pointer-events-none absolute inset-0 overflow-hidden">
                  {art && !nowPlayingOpen && <img src={art} alt="" className="absolute inset-0 size-full object-cover" />}
                </div>
              )}
              <main ref={mainRef} className="relative z-10 min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6 pb-6 min-[1330px]:px-8">
                <AnimatePresence>
                  {bannerText && (
                    <motion.div
                      key={bannerText}
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.14 }}
                      className="pt-4"
                    >
                      <div
                        role={isErrorBanner ? "alert" : "status"}
                        className={cn(
                          "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-xs",
                          isErrorBanner
                            ? "border-rose-400/30 bg-rose-950/60 text-rose-100"
                            : "border-[var(--accent)]/30 bg-[var(--card-bg)] text-[var(--text-primary)]",
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          {isErrorBanner ? (
                            <AlertCircle aria-hidden="true" className="size-4 shrink-0 text-rose-300" />
                          ) : isProgressBanner ? (
                            <Loader2 aria-hidden="true" className="size-3.5 shrink-0 animate-spin text-[var(--accent)]" />
                          ) : (
                            <CheckCircle2 aria-hidden="true" className="size-3.5 shrink-0 text-[var(--accent)]" />
                          )}
                          <span className="truncate">{bannerText}</span>
                        </div>
                        <button
                          type="button"
                          onClick={handleDismissBanner}
                          aria-label="Dismiss notification"
                          className="grid size-6 shrink-0 place-items-center rounded-md text-current/70 transition-colors hover:bg-white/10 hover:text-current cursor-pointer"
                        >
                          <X aria-hidden="true" className="size-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={openAlbum?.id ?? activeView}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.12 }}
                  >
                  {activeView === "home" && (
                    <HomeView
                      albums={visibleAlbums}
                      tracks={visibleTracks}
                      currentTrackId={state.current_track?.id ?? null}
                      onOpenAlbum={(album) => {
                        setSearchQuery("");
                        setSearchFilter("all");
                        navigate("library", album);
                      }}
                      onPlayList={playTrackList}
                      onAddFolder={() => void api.addFolderDialog().then(setState)}
                      onOpenFiles={() => void api.openFilesDialog().then(setState)}
                    />
                  )}
                  {activeView === "library" && (
                    <LibraryView
                      tracks={filteredTracks}
                      totalTracks={visibleTracks.length}
                      albums={visibleAlbums}
                      openAlbum={openAlbum}
                      artists={visibleArtists}
                      smartPlaylists={visibleSmartPlaylists}
                      currentTrackId={state.current_track?.id ?? null}
                      isPlaying={state.playback.is_playing}
                      scanning={state.scanning}
                      rowDensity={state.settings.track_row_density}
                      activeFilter={searchFilter}
                      onFilterChange={setSearchFilter}
                      onPlayList={playTrackList}
                      onToggleFavorite={(id) =>
                        void api.toggleFavorite(id).then(setState)
                      }
                      onAddFolder={() => void api.addFolderDialog().then(setState)}
                      onOpenFiles={() => void api.openFilesDialog().then(setState)}
                    />
                  )}

                  {activeView === "folders" && (
                    <FoldersView
                      watchedFolders={state.watched_folders}
                      folderSummaries={state.folders}
                      scanning={state.scanning}
                      onAddFolder={() => void api.addFolderDialog().then(setState)}
                      onRescan={() => void api.rescanLibrary().then(setState)}
                      onRemoveFolder={(p) =>
                        void api.removeFolder(p).then(setState)
                      }
                    />
                  )}

                  {activeView === "equalizer" && (
                    <EqualizerView
                      equalizer={state.equalizer}
                      presets={state.eq_presets}
                      bodeCurve={state.bode_curve}
                      devices={state.devices}
                      preferredDeviceId={state.preferred_device_id}
                      isUpdatingAudioOutput={isUpdatingAudioOutput}
                      outputMode={state.playback.output_mode}
                      signalPath={state.playback.signal_path}
                      speed={state.playback.speed}
                      deviceEqProfiles={state.device_eq_profiles}
                      accentHex={state.palette.accent}
                      onUpdateEqualizer={handleUpdateEq}
                      onApplyPreset={(n) =>
                        void api.applyEqPreset(n).then(setState)
                      }
                      onImportAutoEq={() =>
                        void api.importAutoeqDialog().then(setState)
                      }
                      onSetOutputMode={(m) =>
                        void api.setOutputMode(m).then(setState)
                      }
                      onSetOutputDevice={handleOutputDeviceChange}
                      onSetSpeed={(sp) => void api.setSpeed(sp).then(setState)}
                      onSaveDeviceEq={() => void api.saveDeviceEq().then(setState)}
                      onApplyDeviceEq={(k) =>
                        void api.applyDeviceEq(k).then(setState)
                      }
                      onDeleteDeviceEq={(k) =>
                        void api.deleteDeviceEq(k).then(setState)
                      }
                    />
                  )}

                  {activeView === "queue" && (
                    <QueueView
                      tracks={state.tracks}
                      queueIds={state.queue_ids}
                      currentIndex={state.current_index}
                      onPlayTrack={playTrackById}
                      onRemoveFromQueue={(idx) =>
                        void api.removeFromQueue(idx).then(setState)
                      }
                      onClearQueue={() => void api.clearQueue().then(setState)}
                    />
                  )}

                  {activeView === "settings" && (
                    <SettingsView
                      settings={state.settings}
                      host={state.host}
                      devices={state.devices}
                      preferredDeviceId={state.preferred_device_id}
                      outputMode={state.playback.output_mode}
                      equalizer={state.equalizer}
                      isUpdatingAudioOutput={isUpdatingAudioOutput}
                      hiddenShortTracksCount={hiddenShortTracksCount}
                      scanning={state.scanning}
                      onOutputDeviceChange={handleOutputDeviceChange}
                      onRefreshOutputDevices={() => void updateAudioOutput(api.getFullState)}
                      onSetOutputMode={(m) => void api.setOutputMode(m).then(setState)}
                      onUpdateEqualizer={handleUpdateEq}
                      onOpenEqualizer={() => navigate("equalizer")}
                      onUpdateSettings={handleUpdateSettings}
                      onAddExcludedFolder={(rule) =>
                        void api.addExcludedFolder(rule).then(setState)
                      }
                      onPickExcludedFolder={() =>
                        void api
                          .pickExcludedFolderDialog()
                          .then(setState)
                          .catch((err) => setErrorBanner(String(err)))
                      }
                      onRemoveExcludedFolder={(rule) =>
                        void api.removeExcludedFolder(rule).then(setState)
                      }
                      onResetExcludedFolders={() =>
                        void api.resetExcludedFolders().then(setState)
                      }
                      onOpenDataFolder={() =>
                        void api
                          .openDataFolder()
                          .catch((err) => setErrorBanner(String(err)))
                      }
                      onPreviewStreamOverlay={(style) =>
                        void api
                          .openStreamOverlayPreview(style)
                          .catch((err) => setErrorBanner(String(err)))
                      }
                      onClearArtworkCache={() =>
                        void api
                          .clearArtworkCache()
                          .then(setState)
                          .catch((err) => setErrorBanner(String(err)))
                      }
                      onQuitApp={() => void api.quitApp()}
                    />
                  )}
                  </motion.div>
                </AnimatePresence>
              </main>
            </div>

            {activeView === "library" && state.settings.show_right_panel && (
              <PlayingPanel
                track={state.current_track}
                tracks={state.tracks}
                queueIds={state.queue_ids}
                currentIndex={state.current_index}
                onOpenNowPlaying={() => setNowPlayingOpen(true)}
                onOpenQueue={() => navigate("queue")}
                onPlayTrack={playTrackById}
              />
            )}
          </div>

          <PlaybackDock
            track={state.current_track}
            playback={state.playback}
            shuffle={state.shuffle_enabled}
            repeatMode={state.repeat_mode}
            nowPlayingOpen={nowPlayingOpen}
            onExpandNowPlaying={() => setNowPlayingOpen((open) => !open)}
            onOpenAudioOutput={() => {
              setNowPlayingOpen(false);
              navigate("settings");
            }}
            onOpenQueue={() => {
              setNowPlayingOpen(false);
              navigate("queue");
            }}
            onTogglePlay={() =>
              void api
                .togglePlay()
                .then((s) => {
                  setErrorBanner(null);
                  setState(s);
                })
                .catch((err) => setErrorBanner(String(err)))
            }
            onPrev={() => void api.prevTrack().then(setState)}
            onNext={() => void api.nextTrack().then(setState)}
            onSeekMs={(ms) => void api.seekMs(ms).then(setState)}
            onSetVolume={(v, save) => {
              setState((prev) =>
                prev
                  ? { ...prev, playback: { ...prev.playback, volume: v, muted: false } }
                  : prev,
              );
              void api.setVolume(v, save);
            }}
            onToggleMute={() => void api.toggleMute().then(setState)}
            onToggleShuffle={() => void api.toggleShuffle().then(setState)}
            onCycleRepeat={() => void api.cycleRepeat().then(setState)}
            onToggleFavorite={(id) =>
              void api.toggleFavorite(id).then(setState)
            }
          />
        </div>

        <NowPlayingOverlay
          open={nowPlayingOpen}
          track={state.current_track}
          tracks={state.tracks}
          queueIds={state.queue_ids}
          currentIndex={state.current_index}
          playback={state.playback}
          lyrics={lyrics}
          ambientGlowEnabled={ambientGlowEnabled}
          onClose={() => setNowPlayingOpen(false)}
          onCloseToTray={() => void api.closeToTray()}
          onSeekMs={(ms) => void api.seekMs(ms).then(setState)}
          onPlayTrack={playTrackById}
          onSaveTags={async (payload) => {
            const next = await api.saveTrackTags(payload);
            setState(next);
          }}
        />
      </div>
    </TooltipProvider>
  );
}
export default App;
