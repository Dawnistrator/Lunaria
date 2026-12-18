"use client";

import React from "react";
import Image from "next/image";
import { AndroidLogo, WindowsLogo } from "@phosphor-icons/react";
import { useAppPreferences } from "@/components/Providers";
import { LunariaMark } from "@/components/LunariaMark";
import { chooseEdition, type EditionPlatform } from "@/lib/editionEvents";
import type { EditionGuideItem } from "@/lib/i18n";

const DOWNLOAD_ANCHOR: Record<EditionPlatform, string> = {
  android: "#download",
  windows: "#download-windows",
};

/** Catalog numbers printed on each spine: LUN-00x for Android, LUN-10x for Windows. */
const CATALOG_BASE: Record<EditionPlatform, number> = { android: 1, windows: 101 };

/** Obi colors follow each edition's icon tile. */
const OBI: Record<EditionGuideItem["id"], { background: string; color: string; divider?: string }> = {
  standard: { background: "#32428a", color: "#f4f6fc" },
  eclipse: { background: "#000000", color: "#f4f6fc" },
  classic: { background: "#dde3f0", color: "#161e42", divider: "#161e42" },
};

function catalogNumber(platform: EditionPlatform, idx: number) {
  return `LUN-${String(CATALOG_BASE[platform] + idx).padStart(3, "0")}`;
}

export function EditionsGuide() {
  const { copy } = useAppPreferences();
  const guide = copy.editions;

  return (
    <section id="editions" className="rule-top">
      <div className="wrap py-14 md:py-20">
        <p className="kicker">{guide.sectionLabel}</p>
        <h2 className="heading-2 mt-4 max-w-[16em] text-[var(--text-primary)]">{guide.heading}</h2>
        <p className="lead mt-5 max-w-[46em] text-[var(--text-secondary)]">{guide.lead}</p>

        {(["android", "windows"] as const).map((platform) => {
          const Icon = platform === "android" ? AndroidLogo : WindowsLogo;
          return (
            <div key={platform} className="mt-10">
              <h3 className="flex items-center gap-2.5 pb-3 text-[var(--text-primary)]" style={{ borderBottom: "2px solid var(--ink)" }}>
                <Icon size={22} weight="fill" aria-hidden="true" />
                <span className="heading-5">{guide.tabs[platform]}</span>
                <span className="kicker ml-auto">
                  {catalogNumber(platform, 0)} – {catalogNumber(platform, guide[platform].length - 1)}
                </span>
              </h3>

              <div className={`mt-5 grid gap-5 ${platform === "android" ? "md:grid-cols-2 lg:grid-cols-3" : "lg:grid-cols-2"}`}>
                {guide[platform].map((item, idx) =>
                  platform === "android" ? (
                    <JewelCase
                      key={item.id}
                      item={item}
                      catalog={catalogNumber(platform, idx)}
                      bestForLabel={guide.bestForLabel}
                      ctaLabel={guide.downloadCta.replace("{name}", item.name)}
                    />
                  ) : (
                    <DesktopCase
                      key={item.id}
                      item={item}
                      catalog={catalogNumber(platform, idx)}
                      bestForLabel={guide.bestForLabel}
                      ctaLabel={guide.downloadCta.replace("{name}", item.name)}
                    />
                  ),
                )}
              </div>
              <p className="body-6 mt-4 text-[var(--text-muted)]">{guide.sharedNote[platform]}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

interface CaseProps {
  item: EditionGuideItem;
  catalog: string;
  bestForLabel: string;
  ctaLabel: string;
}

function CaseDetails({ item, bestForLabel }: Pick<CaseProps, "item" | "bestForLabel">) {
  return (
    <>
      <p className="body-3 text-[var(--text-primary)]">{item.look}</p>
      <p className="body-6 text-[var(--text-secondary)]">
        <strong className="font-semibold text-[var(--text-primary)]">{bestForLabel}: </strong>
        {item.bestFor}
      </p>
      <ul className="body-6 list-[square] space-y-1.5 pl-5 text-[var(--text-secondary)] marker:text-[var(--accent)]">
        {item.highlights.map((highlight) => (
          <li key={highlight}>{highlight}</li>
        ))}
      </ul>
    </>
  );
}

function CaseCta({ item, platform, label }: { item: EditionGuideItem; platform: EditionPlatform; label: string }) {
  return (
    <a
      href={DOWNLOAD_ANCHOR[platform]}
      onClick={() => chooseEdition({ platform, id: item.id })}
      className="btn-secondary button-sm mt-auto inline-flex min-h-11 items-center self-start px-4 py-2 no-underline"
    >
      {label}
    </a>
  );
}

/** An Android edition as a jewel case: an obi strip down the spine, then the screenshots and notes. */
function JewelCase({ item, catalog, bestForLabel, ctaLabel }: CaseProps) {
  const obi = OBI[item.id];
  const headingId = `edition-android-${item.id}`;

  return (
    <article aria-labelledby={headingId} className="ink-card flex min-w-0">
      <div
        className="flex w-10 flex-none items-start justify-center py-4 sm:w-11"
        style={{
          backgroundColor: obi.background,
          color: obi.color,
          borderRight: obi.divider ? `2px solid ${obi.divider}` : undefined,
        }}
      >
        <span className="obi-text mono-tabular text-[0.6875rem] font-bold tracking-[0.2em] sm:text-xs">
          {catalog} · {item.minOs}
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 sm:p-5">
        <div className="grid grid-cols-2 gap-2.5">
          {item.shots.map((shot) => (
            <figure key={shot.src} className="min-w-0">
              <Image
                src={shot.src}
                alt={shot.alt}
                width={shot.width}
                height={shot.height}
                sizes="(min-width: 1024px) 150px, (min-width: 768px) 160px, 42vw"
                className="block h-auto w-full rounded-[10px]"
                style={{ border: "2px solid var(--ink)" }}
              />
              <figcaption className="mono-tabular mt-1.5 text-center text-[0.6875rem] tracking-[0.06em] text-[var(--text-muted)] uppercase">
                {shot.label}
              </figcaption>
            </figure>
          ))}
        </div>

        <header className="flex items-center gap-2.5">
          <LunariaMark variant={item.id} className="h-8 w-8 shrink-0 rounded-[8px]" />
          <div className="min-w-0">
            <h4 id={headingId} className="heading-5 text-[var(--text-primary)]">
              {item.name}
            </h4>
            <p className="mono-tabular text-xs [overflow-wrap:anywhere] text-[var(--text-muted)]">{item.stack}</p>
          </div>
        </header>

        <CaseDetails item={item} bestForLabel={bestForLabel} />
        <CaseCta item={item} platform="android" label={ctaLabel} />
      </div>
    </article>
  );
}

/** A Windows edition: the obi wraps the top of the case as a band. */
function DesktopCase({ item, catalog, bestForLabel, ctaLabel }: CaseProps) {
  const obi = OBI[item.id];
  const headingId = `edition-windows-${item.id}`;
  const shot = item.shots[0];

  return (
    <article aria-labelledby={headingId} className="ink-card flex min-w-0 flex-col">
      <p
        className="mono-tabular px-4 py-2 text-xs font-bold tracking-[0.2em] uppercase"
        style={{ backgroundColor: obi.background, color: obi.color }}
      >
        {catalog} · {item.minOs} · {item.stack}
      </p>

      <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 sm:p-5">
        {shot && (
          <Image
            src={shot.src}
            alt={shot.alt}
            width={shot.width}
            height={shot.height}
            sizes="(min-width: 1024px) 540px, 92vw"
            className="block h-auto w-full rounded-[8px]"
            style={{ border: "2px solid var(--ink)" }}
          />
        )}

        <header className="flex items-center gap-2.5">
          <LunariaMark variant={item.id} className="h-8 w-8 shrink-0 rounded-[8px]" />
          <h4 id={headingId} className="heading-5 min-w-0 text-[var(--text-primary)]">
            {item.name}
          </h4>
        </header>

        <CaseDetails item={item} bestForLabel={bestForLabel} />
        <CaseCta item={item} platform="windows" label={ctaLabel} />
      </div>
    </article>
  );
}
