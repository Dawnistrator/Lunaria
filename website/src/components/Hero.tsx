"use client";

import React from "react";
import { ArrowDown, ArrowUpRight } from "@phosphor-icons/react";
import { useAppPreferences } from "@/components/Providers";
import { GITHUB_REPO_URL } from "@/lib/releases";

interface HeroProps {
  latestTag: string;
}

export function Hero({ latestTag }: HeroProps) {
  const { copy } = useAppPreferences();
  const primaryLabel = copy.hero.primaryCta.replace(/v\d+\.\d+\.\d+/, latestTag);

  return (
    <section className="wrap grid items-center gap-x-16 gap-y-14 pt-10 pb-16 md:pt-16 md:pb-24 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:pt-20">
      <div className="flex min-w-0 flex-col items-start gap-6 md:gap-7">
        <p className="kicker">{copy.hero.kicker}</p>

        <h1 className="display-1 max-w-[12em] text-[var(--text-primary)]">
          {copy.hero.headline}{" "}
          <em className="text-[var(--accent)] italic">{copy.hero.headlineAccent}</em>
        </h1>

        <p className="lead max-w-[34em] text-[var(--text-secondary)]">
          {copy.hero.subheadline}
        </p>

        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <a
            href="#download"
            className="btn-primary button-md inline-flex min-h-13 w-full items-center justify-center gap-2 px-6 py-3 text-center no-underline sm:w-auto"
          >
            <span>{primaryLabel}</span>
            <ArrowDown size={18} aria-hidden="true" />
          </a>

          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary button-md inline-flex min-h-13 w-full items-center justify-center gap-2 px-6 py-3 text-center no-underline sm:w-auto"
          >
            <span>{copy.hero.secondaryCta}</span>
            <ArrowUpRight size={18} aria-hidden="true" />
          </a>
        </div>

        <p className="caption-2 mono-tabular leading-relaxed text-[var(--text-muted)]">
          {copy.hero.proofLine}
        </p>
      </div>

      <div className="flex min-w-0 justify-center lg:justify-end">
        <AlbumCover bubble={copy.hero.bubble} />
      </div>
    </section>
  );
}

/**
 * The hero art: Lunaria as the cover of a record. A Lunar Indigo square with a pale moon,
 * screentone along the bottom, a paper obi strip down the spine, and a speech balloon.
 * Everything but the balloon is decoration.
 */
function AlbumCover({ bubble }: { bubble: string }) {
  return (
    <div className="relative mt-6 aspect-square w-full max-w-[540px] lg:mt-0">
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          backgroundColor: "var(--lunar-indigo)",
          border: "3px solid var(--ink)",
        }}
      >
        <div
          className="absolute top-[7%] left-[24%] aspect-square w-[64%] rounded-full opacity-[0.16]"
          style={{ backgroundColor: "var(--moon)" }}
        />
        <div className="tone absolute inset-x-0 bottom-0 h-[46%] text-[rgba(244,246,252,0.32)]" />
        <p className="mono-tabular absolute top-3.5 right-4 text-xs tracking-[0.12em] text-[var(--moon)]">
          LUN-001
        </p>
      </div>

      <img
        src="/mascot/lunaria-senang.svg"
        alt=""
        aria-hidden="true"
        width={1066}
        height={1248}
        fetchPriority="high"
        decoding="async"
        className="pointer-events-none absolute bottom-[-5%] left-[20%] h-auto w-[72%] select-none"
      />

      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 flex w-11 flex-col items-center justify-between py-3.5 sm:w-14"
        style={{
          backgroundColor: "var(--bg)",
          border: "3px solid var(--ink)",
        }}
      >
        <span className="obi-text mono-tabular text-[0.6875rem] font-bold tracking-[0.2em] text-[var(--text-primary)] sm:text-xs">
          LUNARIA · OFFLINE HI-RES
        </span>
        <img
          src="/mark.svg"
          alt=""
          width={108}
          height={108}
          decoding="async"
          className="h-7 w-7 rounded-[7px] sm:h-8 sm:w-8"
        />
      </div>

      <p
        className="speech absolute top-[-6%] right-[-1%] max-w-[58%] text-[0.9375rem] sm:right-[-4%] sm:max-w-[240px] sm:text-lg lg:right-[-6%]"
        style={{ "--tail-x": "36%" } as React.CSSProperties}
      >
        {bubble}
      </p>
    </div>
  );
}
