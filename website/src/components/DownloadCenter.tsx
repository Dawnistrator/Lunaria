"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowsClockwise,
  ArrowUpRight,
  Check,
  Copy,
  DownloadSimple,
  Monitor,
  TerminalWindow,
  WarningCircle,
} from "@phosphor-icons/react";
import { LunariaMark } from "@/components/LunariaMark";
import { useAppPreferences } from "@/components/Providers";
import { CHOOSE_EDITION_EVENT, type ChooseEditionDetail } from "@/lib/editionEvents";
import {
  GITHUB_RELEASES_URL,
  type AndroidEditionId,
  type ApkAsset,
  type DesktopAsset,
  type DesktopReleaseInfo,
  type ReleaseInfo,
  type ReleaseResult,
  type WindowsEditionId,
} from "@/lib/releases";

interface DownloadCenterProps {
  initialRelease: ReleaseInfo;
  initialWindowsRelease?: DesktopReleaseInfo | null;
  initialSource: "github" | "fallback";
}

function getEditionAssets(release: ReleaseInfo, edition: AndroidEditionId): ApkAsset[] {
  const fromMap = release.editions?.[edition];
  if (Array.isArray(fromMap)) {
    return fromMap;
  }
  return edition === "standard" ? release.assets : [];
}

function getWindowsEditionAssets(
  windowsRelease: DesktopReleaseInfo | null,
  edition: WindowsEditionId,
): DesktopAsset[] {
  if (!windowsRelease) return [];
  const fromMap = windowsRelease.editions?.[edition];
  if (Array.isArray(fromMap)) {
    return fromMap;
  }
  return edition === "standard" ? windowsRelease.assets : [];
}

function getWindowsEditionRelease(
  windowsRelease: DesktopReleaseInfo | null,
  edition: WindowsEditionId,
) {
  if (!windowsRelease) return null;
  const editionReleases = windowsRelease.editionReleases;
  if (editionReleases && Object.prototype.hasOwnProperty.call(editionReleases, edition)) {
    return editionReleases[edition];
  }
  return edition === "standard" || getWindowsEditionAssets(windowsRelease, edition).length > 0
    ? windowsRelease
    : null;
}

export function DownloadCenter({
  initialRelease,
  initialWindowsRelease = null,
  initialSource,
}: DownloadCenterProps) {
  const { locale, copy } = useAppPreferences();
  const [release, setRelease] = useState<ReleaseInfo>(initialRelease);
  const [windowsRelease, setWindowsRelease] = useState<DesktopReleaseInfo | null>(
    initialWindowsRelease,
  );
  const [source, setSource] = useState<"github" | "fallback">(initialSource);
  const [selectedEdition, setSelectedEdition] = useState<AndroidEditionId>("standard");
  const [selectedAbi, setSelectedAbi] = useState<string>(
    getEditionAssets(initialRelease, "standard")[0]?.abi ?? "arm64-v8a",
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const [buildCmdCopyStatus, setBuildCmdCopyStatus] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const [selectedWinEdition, setSelectedWinEdition] = useState<WindowsEditionId>("standard");
  const [winShaCopyStatus, setWinShaCopyStatus] = useState<{
    fileName: string | null;
    state: "idle" | "copied" | "failed";
  }>({ fileName: null, state: "idle" });
  const [winBuildCopyStatus, setWinBuildCopyStatus] = useState<"idle" | "copied" | "failed">(
    "idle",
  );

  const editionTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const abiTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const winEditionTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const copyTimerRef = useRef<number | null>(null);
  const buildCmdTimerRef = useRef<number | null>(null);
  const winShaTimerRef = useRef<number | null>(null);
  const winBuildTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (buildCmdTimerRef.current !== null) {
        window.clearTimeout(buildCmdTimerRef.current);
      }
      if (winShaTimerRef.current !== null) {
        window.clearTimeout(winShaTimerRef.current);
      }
      if (winBuildTimerRef.current !== null) {
        window.clearTimeout(winBuildTimerRef.current);
      }
    };
  }, []);

  const editions = copy.download.editions;
  const activeEditionMeta =
    editions.find((item) => item.id === selectedEdition) ?? editions[0];
  const editionAssets = getEditionAssets(release, selectedEdition);
  const selectedAsset: ApkAsset | undefined =
    editionAssets.find((item) => item.abi === selectedAbi) ?? editionAssets[0];

  const winEditions = copy.download.windows.editions;
  const activeWinEditionMeta =
    winEditions.find((item) => item.id === selectedWinEdition) ?? winEditions[0];
  const winEditionAssets = getWindowsEditionAssets(windowsRelease, selectedWinEdition);
  const activeWindowsRelease = getWindowsEditionRelease(windowsRelease, selectedWinEdition);

  const handleSelectEdition = (nextEdition: AndroidEditionId) => {
    setSelectedEdition(nextEdition);
    const nextAssets = getEditionAssets(release, nextEdition);
    const defaultAbi = nextEdition === "classic" ? "armeabi-v7a" : "arm64-v8a";
    setSelectedAbi(nextAssets[0]?.abi ?? defaultAbi);
    setCopyStatus("idle");
    setBuildCmdCopyStatus("idle");
  };

  // The edition guide above sends the visitor's pick here before scrolling to this section.
  useEffect(() => {
    const onChoose = (event: Event) => {
      const { platform, id } = (event as CustomEvent<ChooseEditionDetail>).detail;
      if (platform === "android") {
        handleSelectEdition(id as AndroidEditionId);
      } else if (id !== "classic") {
        handleSelectWinEdition(id);
      }
    };
    window.addEventListener(CHOOSE_EDITION_EVENT, onChoose);
    return () => window.removeEventListener(CHOOSE_EDITION_EVENT, onChoose);
  });

  const handleRefreshRelease = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const response = await fetch("/api/release", { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as ReleaseResult;
      setRelease(data.release);
      setWindowsRelease(data.windowsRelease ?? null);
      setSource(data.source);
      if (data.source === "fallback") {
        setErrorMessage(copy.download.retryHint);
      }
      const nextAssets = getEditionAssets(data.release, selectedEdition);
      if (!nextAssets.some((item) => item.abi === selectedAbi)) {
        const defaultAbi = selectedEdition === "classic" ? "armeabi-v7a" : "arm64-v8a";
        setSelectedAbi(nextAssets[0]?.abi ?? defaultAbi);
      }
    } catch {
      setErrorMessage(copy.download.retryHint);
      setSource("fallback");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopySha = async () => {
    if (!selectedAsset?.sha256) return;
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    try {
      await navigator.clipboard.writeText(selectedAsset.sha256);
      setCopyStatus("copied");
      copyTimerRef.current = window.setTimeout(() => setCopyStatus("idle"), 2200);
    } catch {
      setCopyStatus("failed");
      copyTimerRef.current = window.setTimeout(() => setCopyStatus("idle"), 3000);
    }
  };

  const handleCopyBuildCmd = async () => {
    if (!activeEditionMeta?.gradleCmd) return;
    if (buildCmdTimerRef.current !== null) {
      window.clearTimeout(buildCmdTimerRef.current);
      buildCmdTimerRef.current = null;
    }
    try {
      await navigator.clipboard.writeText(activeEditionMeta.gradleCmd);
      setBuildCmdCopyStatus("copied");
      buildCmdTimerRef.current = window.setTimeout(
        () => setBuildCmdCopyStatus("idle"),
        2200,
      );
    } catch {
      setBuildCmdCopyStatus("failed");
      buildCmdTimerRef.current = window.setTimeout(
        () => setBuildCmdCopyStatus("idle"),
        3000,
      );
    }
  };

  const handleEditionKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    if (editions.length === 0) return;
    let nextIdx: number | null = null;
    if (event.key === "ArrowRight") {
      nextIdx = (idx + 1) % editions.length;
    } else if (event.key === "ArrowLeft") {
      nextIdx = (idx - 1 + editions.length) % editions.length;
    } else if (event.key === "Home") {
      nextIdx = 0;
    } else if (event.key === "End") {
      nextIdx = editions.length - 1;
    }
    if (nextIdx === null) return;
    event.preventDefault();
    const targetEdition = editions[nextIdx];
    if (!targetEdition) return;
    handleSelectEdition(targetEdition.id);
    editionTabRefs.current[nextIdx]?.focus();
  };

  const handleAbiKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (editionAssets.length === 0) return;
    let nextIdx: number | null = null;
    if (event.key === "ArrowRight") {
      nextIdx = (idx + 1) % editionAssets.length;
    } else if (event.key === "ArrowLeft") {
      nextIdx = (idx - 1 + editionAssets.length) % editionAssets.length;
    } else if (event.key === "Home") {
      nextIdx = 0;
    } else if (event.key === "End") {
      nextIdx = editionAssets.length - 1;
    }
    if (nextIdx === null) return;
    event.preventDefault();
    const targetAsset = editionAssets[nextIdx];
    if (!targetAsset) return;
    setSelectedAbi(targetAsset.abi);
    setCopyStatus("idle");
    abiTabRefs.current[nextIdx]?.focus();
  };

  const copyStatusAnnouncement =
    copyStatus === "copied"
      ? copy.download.copiedSha
      : copyStatus === "failed"
        ? copy.download.copyFailed
        : "";

  const buildCmdAnnouncement =
    buildCmdCopyStatus === "copied"
      ? copy.download.copiedBuildCmd
      : buildCmdCopyStatus === "failed"
        ? copy.download.copyFailed
        : "";

  const handleSelectWinEdition = (nextEdition: WindowsEditionId) => {
    setSelectedWinEdition(nextEdition);
    setWinShaCopyStatus({ fileName: null, state: "idle" });
    setWinBuildCopyStatus("idle");
  };

  const handleWinEditionKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    if (winEditions.length === 0) return;
    let nextIdx: number | null = null;
    if (event.key === "ArrowRight") {
      nextIdx = (idx + 1) % winEditions.length;
    } else if (event.key === "ArrowLeft") {
      nextIdx = (idx - 1 + winEditions.length) % winEditions.length;
    } else if (event.key === "Home") {
      nextIdx = 0;
    } else if (event.key === "End") {
      nextIdx = winEditions.length - 1;
    }
    if (nextIdx === null) return;
    event.preventDefault();
    const targetEdition = winEditions[nextIdx];
    if (!targetEdition) return;
    handleSelectWinEdition(targetEdition.id);
    winEditionTabRefs.current[nextIdx]?.focus();
  };

  const handleCopyWinSha = async (fileName: string, sha256: string) => {
    if (!sha256) return;
    if (winShaTimerRef.current !== null) {
      window.clearTimeout(winShaTimerRef.current);
      winShaTimerRef.current = null;
    }
    try {
      await navigator.clipboard.writeText(sha256);
      setWinShaCopyStatus({ fileName, state: "copied" });
      winShaTimerRef.current = window.setTimeout(
        () => setWinShaCopyStatus({ fileName: null, state: "idle" }),
        2200,
      );
    } catch {
      setWinShaCopyStatus({ fileName, state: "failed" });
      winShaTimerRef.current = window.setTimeout(
        () => setWinShaCopyStatus({ fileName: null, state: "idle" }),
        3000,
      );
    }
  };

  const handleCopyWinBuildCmd = async () => {
    if (!activeWinEditionMeta?.buildCmd) return;
    if (winBuildTimerRef.current !== null) {
      window.clearTimeout(winBuildTimerRef.current);
      winBuildTimerRef.current = null;
    }
    try {
      await navigator.clipboard.writeText(activeWinEditionMeta.buildCmd);
      setWinBuildCopyStatus("copied");
      winBuildTimerRef.current = window.setTimeout(() => setWinBuildCopyStatus("idle"), 2200);
    } catch {
      setWinBuildCopyStatus("failed");
      winBuildTimerRef.current = window.setTimeout(() => setWinBuildCopyStatus("idle"), 3000);
    }
  };

  const winShaAnnouncement =
    winShaCopyStatus.state === "copied"
      ? copy.download.copiedSha
      : winShaCopyStatus.state === "failed"
        ? copy.download.copyFailed
        : "";

  const winBuildAnnouncement =
    winBuildCopyStatus === "copied"
      ? copy.download.copiedBuildCmd
      : winBuildCopyStatus === "failed"
        ? copy.download.copyFailed
        : "";

  return (
    <section id="download" className="rule-top">
      <div className="wrap py-14 md:py-20">
        <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-end">
          <div className="min-w-0">
            <p className="kicker">{copy.download.sectionLabel}</p>
            <h2 className="heading-2 mt-4 text-[var(--text-primary)]">
              {copy.download.heading}
            </h2>
            <p className="lead mt-5 max-w-[40em] text-[var(--text-secondary)]">
              {copy.download.lead}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <span className="caption-2 mono-tabular text-[var(--text-muted)]">
                {source === "github"
                  ? copy.download.sourceLive
                  : copy.download.sourceFallback}
              </span>
              <button
                type="button"
                onClick={handleRefreshRelease}
                disabled={isLoading}
                className="btn-secondary button-sm inline-flex min-h-11 items-center gap-2 px-4 py-2"
              >
                <ArrowsClockwise size={16} aria-hidden="true" />
                <span>
                  {isLoading ? copy.download.checkingLatest : copy.download.checkLatest}
                </span>
              </button>
            </div>
          </div>

          {/* Release credits, set like the credits page of a booklet. */}
          <div className="min-w-0">
            <h3 className="kicker">{copy.download.creditsLabel}</h3>
            <dl className="mt-3" style={{ borderTop: "2px solid var(--ink)" }}>
              {copy.download.credits.map((credit) => (
                <div
                  key={credit.term}
                  className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-3"
                  style={{ borderBottom: "1px solid var(--hairline-strong)" }}
                >
                  <dt className="mono-tabular text-sm text-[var(--text-muted)]">{credit.term}</dt>
                  <span aria-hidden="true" className="lead-dots" />
                  <dd className="body-6 text-[var(--text-primary)]">{credit.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {errorMessage && (
          <div
            role="status"
            className="lunaria-raised mt-6 flex items-center gap-2.5 p-4 text-[var(--text-secondary)]"
          >
            <WarningCircle
              size={18}
              aria-hidden="true"
              className="shrink-0 text-[var(--accent)]"
            />
            <span className="body-6">{errorMessage}</span>
          </div>
        )}

        <div className="relative mt-10 sm:mt-36">
          <img
            src="/mascot/lunaria-melambai.svg"
            alt=""
            aria-hidden="true"
            width={1139}
            height={1248}
            loading="lazy"
            decoding="async"
            className="mascot-sticker pointer-events-none absolute right-6 bottom-full z-[2] -mb-7 hidden h-auto w-32 select-none sm:block lg:right-10 lg:w-36"
          />
        <div className="ink-card relative p-4 sm:p-6" aria-busy={isLoading}>
          {/* Step 1: Android Edition Picker */}
          <div>
            <p className="body-5 text-[var(--text-muted)]">{copy.download.editionsLabel}</p>

            <div
              role="tablist"
              aria-label={copy.download.editionsLabel}
              className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              {editions.map((edition, idx) => {
                const selected = selectedEdition === edition.id;
                return (
                  <button
                    key={edition.id}
                    ref={(el) => {
                      editionTabRefs.current[idx] = el;
                    }}
                    id={`edition-tab-${edition.id}`}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls="edition-panel"
                    tabIndex={selected ? 0 : -1}
                    onClick={() => handleSelectEdition(edition.id)}
                    onKeyDown={(e) => handleEditionKeyDown(e, idx)}
                    className="pick flex min-w-0 flex-col justify-between p-4 text-left"
                  >
                    <div>
                      <div className="flex items-start gap-3">
                        <LunariaMark
                          variant={edition.id}
                          className="h-10 w-10 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="title-3 text-[var(--text-primary)]">
                            {edition.name}
                          </div>
                          <div
                            className="caption-4 mono-tabular mt-0.5"
                            style={{
                              color: selected ? "var(--accent)" : "var(--text-muted)",
                            }}
                          >
                            {edition.badge}
                          </div>
                        </div>
                      </div>

                      <p className="body-6 mt-3 text-[var(--text-secondary)]">
                        {edition.summary}
                      </p>
                    </div>

                    <div className="caption-4 mono-tabular mt-3 [overflow-wrap:anywhere] text-[var(--text-muted)]">
                      {edition.iconColorLabel} · {edition.packageId}
                    </div>
                  </button>
                );
              })}
            </div>

            <p className="caption-2 mt-3 text-[var(--text-muted)]">
              {copy.download.sideBySideNote}
            </p>
          </div>

          {/* Step 2: APK Architecture & Release Asset Panel */}
          <div
            id="edition-panel"
            role="tabpanel"
            aria-labelledby={`edition-tab-${selectedEdition}`}
            className="mt-6 pt-6"
            style={{ borderTop: "1px solid var(--hairline)" }}
          >
            {isLoading ? (
              <div className="space-y-3" aria-live="polite">
                <p className="body-5 text-[var(--text-secondary)]">
                  {copy.download.loadingState}
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {["arm64", "univ", "arm32"].map((slot) => (
                    <div
                      key={slot}
                      className="h-12 opacity-60 lunaria-raised"
                    />
                  ))}
                </div>
              </div>
            ) : editionAssets.length === 0 ? (
              <div className="lunaria-raised p-4 sm:p-6">
                <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
                  <div className="min-w-0 max-w-[680px]">
                    <div className="flex items-center gap-3">
                      <LunariaMark
                        variant={selectedEdition}
                        className="h-9 w-9 shrink-0"
                      />
                      <div>
                        <h3 className="title-3 text-[var(--text-primary)]">
                          {activeEditionMeta.name}
                        </h3>
                        <p className="caption-4 text-[var(--accent)]">
                          {copy.download.pendingReleaseHeading}
                        </p>
                      </div>
                    </div>

                    <p className="body-6 mt-3 text-[var(--text-secondary)]">
                      {copy.download.pendingReleaseBody}
                    </p>

                    <div className="mt-4">
                      <div className="caption-4 text-[var(--text-muted)]">
                        {copy.download.buildLocallyLabel}
                      </div>
                      <div
                        className="mt-1.5 flex flex-col gap-2 p-2.5 sm:flex-row sm:items-center sm:justify-between"
                        style={{
                          backgroundColor: "var(--surface)",
                          border: "1px solid var(--hairline)",
                        }}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto px-1.5 py-1">
                          <TerminalWindow
                            size={15}
                            aria-hidden="true"
                            className="shrink-0 text-[var(--accent)]"
                          />
                          <code className="caption-4 mono-tabular whitespace-nowrap text-[var(--text-primary)]">
                            {activeEditionMeta.gradleCmd}
                          </code>
                        </div>
                        <button
                          type="button"
                          onClick={handleCopyBuildCmd}
                          className="btn-secondary caption-4 inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 px-3 py-1.5 sm:w-auto"
                        >
                          {buildCmdCopyStatus === "copied" ? (
                            <Check
                              size={15}
                              aria-hidden="true"
                              className="text-[var(--accent)]"
                            />
                          ) : (
                            <Copy size={15} aria-hidden="true" />
                          )}
                          <span>
                            {buildCmdCopyStatus === "copied"
                              ? copy.download.copiedBuildCmd
                              : buildCmdCopyStatus === "failed"
                                ? copy.download.copyFailed
                                : copy.download.copyBuildCmd}
                          </span>
                        </button>
                        <span role="status" aria-live="polite" className="sr-only">
                          {buildCmdAnnouncement}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row lg:shrink-0 lg:flex-col lg:items-end">
                    <a
                      href={release.htmlUrl || GITHUB_RELEASES_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary button-sm inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 py-2 text-center no-underline sm:w-auto"
                    >
                      <span>{copy.download.viewAllReleases}</span>
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <p className="body-5 text-[var(--text-muted)]">{copy.download.archLabel}</p>

                <div
                  role="tablist"
                  aria-label={copy.download.archLabel}
                  className={
                    editionAssets.length <= 2
                      ? "mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                      : editionAssets.length === 3
                        ? "mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3"
                        : "mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5"
                  }
                >
                  {editionAssets.map((asset, idx) => {
                    const selected = selectedAsset?.abi === asset.abi;
                    return (
                      <button
                        key={`${selectedEdition}-${asset.abi}`}
                        ref={(el) => {
                          abiTabRefs.current[idx] = el;
                        }}
                        id={`abi-tab-${selectedEdition}-${asset.abi}`}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        aria-controls="apk-asset-panel"
                        tabIndex={selected ? 0 : -1}
                        onClick={() => {
                          setSelectedAbi(asset.abi);
                          setCopyStatus("idle");
                        }}
                        onKeyDown={(e) => handleAbiKeyDown(e, idx)}
                        className="pick pick-solid flex min-h-12 min-w-0 flex-col items-start justify-center px-3.5 py-2.5 text-left"
                      >
                        <div className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1">
                          <span className="button-sm mono-tabular whitespace-nowrap">
                            {asset.label}
                          </span>
                          {asset.recommended && (
                            <span
                              className="caption-4 whitespace-nowrap px-1.5 py-0.5"
                              style={{
                                border: "1px solid currentColor",
                                color: selected ? "inherit" : "var(--accent)",
                              }}
                            >
                              {copy.download.recommendedBadge}
                            </span>
                          )}
                        </div>
                        <span
                          className="caption-4 mono-tabular mt-1"
                          style={{
                            color: selected ? "inherit" : "var(--text-muted)",
                            opacity: selected ? 0.85 : 1,
                          }}
                        >
                          {asset.sizeFormatted}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {selectedAsset && (
                  <div
                    id="apk-asset-panel"
                    role="tabpanel"
                    aria-labelledby={`abi-tab-${selectedEdition}-${selectedAsset.abi}`}
                    className="mt-6 grid gap-6 pt-6 lg:grid-cols-12 lg:items-center"
                    style={{ borderTop: "1px solid var(--hairline)" }}
                  >
                    <div className="min-w-0 lg:col-span-8">
                      <div className="grid grid-cols-2 gap-4 sm:grid-cols-[auto_auto_minmax(0,1fr)] sm:gap-x-8">
                        <div>
                          <div className="caption-4 text-[var(--text-muted)]">
                            {copy.download.versionLabel}
                          </div>
                          <div className="title-3 mono-tabular mt-1 whitespace-nowrap text-[var(--text-primary)]">
                            {release.tagName}
                          </div>
                        </div>
                        <div>
                          <div className="caption-4 text-[var(--text-muted)]">
                            {copy.download.sizeLabel}
                          </div>
                          <div className="title-3 mono-tabular mt-1 whitespace-nowrap text-[var(--text-primary)]">
                            {selectedAsset.sizeFormatted}
                          </div>
                        </div>
                        <div className="col-span-2 min-w-0 sm:col-span-1">
                          <div className="caption-4 text-[var(--text-muted)]">
                            {copy.download.fileNameLabel}
                          </div>
                          <div className="body-5 mono-tabular mt-1 [overflow-wrap:anywhere] text-[var(--text-primary)]">
                            {selectedAsset.fileName}
                          </div>
                        </div>
                      </div>

                      <p className="body-3 mt-4 text-[var(--text-secondary)]">
                        {selectedAsset.description[locale]}
                      </p>

                      {selectedAsset.sha256 && (
                        <div className="mt-4">
                          <div className="caption-4 text-[var(--text-muted)]">
                            {copy.download.shaLabel}
                          </div>
                          <div className="lunaria-raised mt-1.5 flex flex-col gap-2 p-2.5 sm:flex-row sm:items-center sm:justify-between">
                            {/* Digests wrap instead of scrolling, so all 64 characters stay visible for comparison. */}
                            <div className="min-w-0 flex-1 px-1.5 py-1">
                              <code className="caption-4 mono-tabular break-all text-[var(--text-secondary)]">
                                {selectedAsset.sha256}
                              </code>
                            </div>
                            <button
                              type="button"
                              onClick={handleCopySha}
                              className="btn-secondary caption-4 inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 px-3 py-1.5 sm:w-auto"
                            >
                              {copyStatus === "copied" ? (
                                <Check
                                  size={15}
                                  aria-hidden="true"
                                  className="text-[var(--accent)]"
                                />
                              ) : (
                                <Copy size={15} aria-hidden="true" />
                              )}
                              <span>
                                {copyStatus === "copied"
                                  ? copy.download.copiedSha
                                  : copyStatus === "failed"
                                    ? copy.download.copyFailed
                                    : copy.download.copySha}
                              </span>
                            </button>
                            <span role="status" aria-live="polite" className="sr-only">
                              {copyStatusAnnouncement}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap lg:col-span-4 lg:flex-col lg:items-end">
                      <a
                        href={selectedAsset.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-primary button-md inline-flex min-h-12 w-full items-center justify-center gap-2 px-5 py-3 text-center no-underline sm:w-auto"
                      >
                        <DownloadSimple size={18} aria-hidden="true" />
                        <span>
                          {copy.download.downloadApk} {activeEditionMeta.name} ({selectedAsset.abi})
                        </span>
                      </a>

                      <a
                        href={release.htmlUrl || GITHUB_RELEASES_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary button-sm inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 py-2 text-center no-underline sm:w-auto"
                      >
                        <span>{copy.download.viewAllReleases}</span>
                        <ArrowUpRight size={16} aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        </div>

        {/* Lunaria Desktop for Windows x64 */}
        <div id="download-windows" className="ink-card mt-6 p-4 sm:p-6">
          <div className="min-w-0 max-w-[680px]">
            <div className="flex flex-wrap items-center gap-2.5">
              <Monitor size={18} aria-hidden="true" className="text-[var(--accent)]" />
              <span className="caption-4 mono-tabular px-2.5 py-1 text-[var(--text-secondary)] lunaria-raised">
                {copy.download.windows.badge}
              </span>
              {activeWindowsRelease && (
                <span className="caption-4 mono-tabular text-[var(--accent)]">
                  {activeWindowsRelease.tagName}
                </span>
              )}
            </div>
            <h3 className="heading-5 mt-3 text-[var(--text-primary)]">
              {copy.download.windows.heading}
            </h3>
            <p className="body-3 mt-2 text-[var(--text-secondary)]">
              {copy.download.windows.description}
            </p>
          </div>

          <div className="mt-6">
            <p className="body-5 text-[var(--text-muted)]">
              {copy.download.windows.editionsLabel}
            </p>

            <div
              role="tablist"
              aria-label={copy.download.windows.editionsLabel}
              className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2"
            >
              {winEditions.map((edition, idx) => {
                const selected = selectedWinEdition === edition.id;
                return (
                  <button
                    key={edition.id}
                    ref={(el) => {
                      winEditionTabRefs.current[idx] = el;
                    }}
                    id={`win-edition-tab-${edition.id}`}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls="windows-edition-panel"
                    tabIndex={selected ? 0 : -1}
                    onClick={() => handleSelectWinEdition(edition.id)}
                    onKeyDown={(e) => handleWinEditionKeyDown(e, idx)}
                    className="pick flex min-w-0 flex-col justify-between p-4 text-left"
                  >
                    <div>
                      <div className="flex items-start gap-3">
                        <LunariaMark
                          variant={edition.id}
                          className="h-10 w-10 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="title-3 text-[var(--text-primary)]">
                            {edition.name}
                          </div>
                          <div
                            className="caption-4 mono-tabular mt-0.5"
                            style={{
                              color: selected ? "var(--accent)" : "var(--text-muted)",
                            }}
                          >
                            {edition.badge}
                          </div>
                        </div>
                      </div>

                      <p className="body-6 mt-3 text-[var(--text-secondary)]">
                        {edition.summary}
                      </p>
                    </div>

                    <div className="caption-4 mono-tabular mt-3 [overflow-wrap:anywhere] text-[var(--text-muted)]">
                      {edition.iconColorLabel} · {edition.stackLabel}
                    </div>
                  </button>
                );
              })}
            </div>

            <p className="caption-2 mt-3 text-[var(--text-muted)]">
              {copy.download.windows.sideBySideNote}
            </p>
          </div>

          <div
            id="windows-edition-panel"
            role="tabpanel"
            aria-labelledby={`win-edition-tab-${selectedWinEdition}`}
            className="mt-6 pt-6"
            style={{ borderTop: "1px solid var(--hairline)" }}
          >
            {winEditionAssets.length > 0 && windowsRelease ? (
              <div className="space-y-4">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="min-w-0">
                    <div className="caption-4 text-[var(--text-muted)]">
                      {activeWinEditionMeta.stackLabel}
                    </div>
                    <div className="title-3 mono-tabular mt-1 text-[var(--text-primary)]">
                      {activeWinEditionMeta.name}
                      {activeWindowsRelease ? ` · ${activeWindowsRelease.tagName}` : ""}
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap lg:shrink-0 lg:justify-end">
                    {winEditionAssets.map((asset) => (
                      <a
                        key={asset.fileName}
                        href={asset.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={
                          asset.kind === "installer"
                            ? "btn-primary button-md inline-flex min-h-12 w-full items-center justify-center gap-2 px-5 py-3 text-center no-underline sm:w-auto"
                            : "btn-secondary button-sm inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 py-2 text-center no-underline sm:w-auto"
                        }
                      >
                        <DownloadSimple size={17} aria-hidden="true" />
                        <span>
                          {asset.kind === "installer"
                            ? copy.download.windows.installerLabel
                            : copy.download.windows.portableLabel}{" "}
                          ({asset.sizeFormatted})
                        </span>
                      </a>
                    ))}

                    <a
                      href={activeWindowsRelease?.htmlUrl || GITHUB_RELEASES_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary button-sm inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 py-2 text-center no-underline sm:w-auto"
                    >
                      <span>{copy.download.windows.buildFromSourceCta}</span>
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </a>
                  </div>
                </div>

                {winEditionAssets.some((a) => Boolean(a.sha256)) && (
                  <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                    {winEditionAssets
                      .filter((a) => Boolean(a.sha256))
                      .map((asset) => {
                        const isCopied =
                          winShaCopyStatus.fileName === asset.fileName &&
                          winShaCopyStatus.state === "copied";
                        const isFailed =
                          winShaCopyStatus.fileName === asset.fileName &&
                          winShaCopyStatus.state === "failed";
                        return (
                          <div
                            key={`${asset.fileName}-sha`}
                            className="lunaria-raised flex flex-col gap-2 p-2.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 flex-1 px-1.5 py-0.5">
                              <div className="caption-4 [overflow-wrap:anywhere] text-[var(--text-muted)]">
                                {asset.fileName}
                              </div>
                              <code className="caption-4 mono-tabular mt-0.5 block break-all text-[var(--text-secondary)]">
                                {asset.sha256}
                              </code>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyWinSha(asset.fileName, asset.sha256)}
                              className="btn-secondary caption-4 inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 px-3 py-1.5 sm:w-auto"
                            >
                              {isCopied ? (
                                <Check
                                  size={15}
                                  aria-hidden="true"
                                  className="text-[var(--accent)]"
                                />
                              ) : (
                                <Copy size={15} aria-hidden="true" />
                              )}
                              <span>
                                {isCopied
                                  ? copy.download.copiedSha
                                  : isFailed
                                    ? copy.download.copyFailed
                                    : copy.download.copySha}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    <span role="status" aria-live="polite" className="sr-only">
                      {winShaAnnouncement}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="lunaria-raised p-4 sm:p-6">
                <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
                  <div className="min-w-0 max-w-[680px]">
                    <div className="flex items-center gap-3">
                      <LunariaMark
                        variant={selectedWinEdition}
                        className="h-9 w-9 shrink-0"
                      />
                      <div>
                        <h4 className="title-3 text-[var(--text-primary)]">
                          {activeWinEditionMeta.name}
                        </h4>
                        <p className="caption-4 text-[var(--accent)]">
                          {copy.download.windows.pendingEditionHeading}
                        </p>
                      </div>
                    </div>

                    <p className="body-6 mt-3 text-[var(--text-secondary)]">
                      {copy.download.windows.pendingEditionBody}
                    </p>

                    <div className="mt-4">
                      <div className="caption-4 text-[var(--text-muted)]">
                        {copy.download.buildLocallyLabel}
                      </div>
                      <div
                        className="mt-1.5 flex flex-col gap-2 p-2.5 sm:flex-row sm:items-center sm:justify-between"
                        style={{
                          backgroundColor: "var(--surface)",
                          border: "1px solid var(--hairline)",
                        }}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto px-1.5 py-1">
                          <TerminalWindow
                            size={15}
                            aria-hidden="true"
                            className="shrink-0 text-[var(--accent)]"
                          />
                          <code className="caption-4 mono-tabular whitespace-nowrap text-[var(--text-primary)]">
                            {activeWinEditionMeta.buildCmd}
                          </code>
                        </div>
                        <button
                          type="button"
                          onClick={handleCopyWinBuildCmd}
                          className="btn-secondary caption-4 inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 px-3 py-1.5 sm:w-auto"
                        >
                          {winBuildCopyStatus === "copied" ? (
                            <Check
                              size={15}
                              aria-hidden="true"
                              className="text-[var(--accent)]"
                            />
                          ) : (
                            <Copy size={15} aria-hidden="true" />
                          )}
                          <span>
                            {winBuildCopyStatus === "copied"
                              ? copy.download.copiedBuildCmd
                              : winBuildCopyStatus === "failed"
                                ? copy.download.copyFailed
                                : copy.download.copyBuildCmd}
                          </span>
                        </button>
                        <span role="status" aria-live="polite" className="sr-only">
                          {winBuildAnnouncement}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row lg:shrink-0 lg:flex-col lg:items-end">
                    <a
                      href={activeWindowsRelease?.htmlUrl || GITHUB_RELEASES_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary button-sm inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 py-2 text-center no-underline sm:w-auto"
                    >
                      <span>{copy.download.windows.buildFromSourceCta}</span>
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
