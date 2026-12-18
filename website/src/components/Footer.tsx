"use client";

import React, { useMemo } from "react";
import { ArrowDown } from "@phosphor-icons/react";
import { useAppPreferences } from "@/components/Providers";
import HalftoneWordmarkFooter, {
  type FooterColumn,
} from "@/components/ui/halftone-wordmark-footer";
import {
  GITHUB_ISSUES_URL,
  GITHUB_LICENSE_URL,
  GITHUB_RELEASES_URL,
  GITHUB_REPO_URL,
} from "@/lib/releases";

interface FooterProps {
  latestTag?: string;
  windowsTag?: string;
  hideFinalCta?: boolean;
}

export function Footer({
  latestTag = "v1.1.0",
  windowsTag = "win-v1.0.0",
  hideFinalCta = false,
}: FooterProps) {
  const { theme, copy } = useAppPreferences();
  const ctaLabel = copy.footer.ctaButton.replace(/v\d+\.\d+\.\d+/, latestTag);

  // The back cover: the page's tracklist in the same order and numbers as the navbar, then the
  // project links.
  const columns = useMemo<FooterColumn[]>(
    () => [
      {
        title: copy.footer.columns.tracklist,
        links: [
          { label: copy.nav.signalPath, href: "/#signal-path" },
          { label: copy.nav.features, href: "/#capabilities" },
          { label: copy.nav.privacy, href: "/#privacy" },
          { label: copy.nav.editions, href: "/#editions" },
          { label: copy.nav.download, href: "/#download" },
          { label: copy.nav.faq, href: "/#faq" },
        ].map((link, idx) => ({ ...link, number: String(idx + 1).padStart(2, "0") })),
      },
      {
        title: copy.footer.columns.project,
        links: [
          { label: copy.footer.links.github, href: GITHUB_REPO_URL, external: true },
          { label: copy.footer.links.releases, href: GITHUB_RELEASES_URL, external: true },
          { label: copy.footer.links.issues, href: GITHUB_ISSUES_URL, external: true },
          { label: copy.footer.links.privacy, href: "/privacy" },
          { label: copy.footer.links.license, href: GITHUB_LICENSE_URL, external: true },
        ],
      },
    ],
    [copy],
  );

  const palette = useMemo(
    () =>
      theme === "light"
        ? { background: "#f4f6fc", ink: "#161e42", warm: "#32428a" }
        : { background: "#0d101b", ink: "#e9ecf8", warm: "#9ab0ff" },
    [theme],
  );

  return (
    <>
      {!hideFinalCta && (
        <section aria-labelledby="final-cta-heading" className="rule-top">
          <div className="wrap flex flex-col gap-6 py-12 sm:flex-row sm:items-end sm:justify-between md:py-16">
            <div className="flex items-end gap-4 sm:gap-6">
              <img
                src="/mascot/lunaria-mengantuk.svg"
                alt=""
                aria-hidden="true"
                width={1147}
                height={1249}
                loading="lazy"
                decoding="async"
                className="mascot-sticker pointer-events-none h-auto w-24 shrink-0 select-none sm:w-32"
              />
              <div className="flex min-w-0 flex-col gap-2 pb-1">
                <p className="kicker">{copy.footer.endLabel}</p>
                <h2 id="final-cta-heading" className="heading-3 max-w-[16em] text-[var(--text-primary)]">
                  {copy.footer.ctaHeading}
                </h2>
              </div>
            </div>
            <a
              href="#download"
              className="btn-primary button-md inline-flex min-h-13 w-full shrink-0 items-center justify-center gap-2 px-6 py-3 text-center no-underline sm:w-auto"
            >
              <span>{ctaLabel}</span>
              <ArrowDown size={18} aria-hidden="true" />
            </a>
          </div>
        </section>
      )}

      <HalftoneWordmarkFooter
        wordmark="lunaria"
        label="Lunaria"
        meta={`Android ${latestTag} · Windows ${windowsTag} · ${copy.footer.metaSuffix}`}
        columns={columns}
        backToTop
        backToTopLabel={copy.footer.backToTop}
        palette={palette}
        fontFamily="inherit"
        fontWeight={500}
        monoFamily="var(--font-mono)"
        dotGap={6}
        radius={84}
        crop={0.2}
        grain={0.45}
        height="clamp(400px, 44vw, 560px)"
        className="font-serif border-t-[3px] border-[var(--ink)]"
      />
    </>
  );
}
