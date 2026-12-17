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

  const columns = useMemo<FooterColumn[]>(
    () => [
      {
        title: copy.footer.columns.product,
        links: [
          { label: copy.nav.signalPath, href: "/#signal-path" },
          { label: copy.nav.features, href: "/#capabilities" },
          { label: copy.nav.download, href: "/#download" },
          { label: copy.nav.faq, href: "/#faq" },
        ],
      },
      {
        title: copy.footer.columns.project,
        links: [
          { label: copy.footer.links.github, href: GITHUB_REPO_URL, external: true },
          { label: copy.footer.links.releases, href: GITHUB_RELEASES_URL, external: true },
          { label: copy.footer.links.issues, href: GITHUB_ISSUES_URL, external: true },
        ],
      },
      {
        title: copy.footer.columns.trust,
        links: [
          { label: copy.footer.links.privacy, href: "/privacy" },
          { label: copy.footer.links.privacyChecks, href: "/#privacy" },
          { label: copy.footer.links.license, href: GITHUB_LICENSE_URL, external: true },
        ],
      },
    ],
    [copy],
  );

  const palette = useMemo(
    () =>
      theme === "light"
        ? { background: "#f5f7fc", ink: "#0e1224", warm: "#32428a" }
        : { background: "#0d101b", ink: "#f4f6fc", warm: "#9ab0ff" },
    [theme],
  );

  return (
    <>
      {!hideFinalCta && (
        <section
          aria-label={copy.footer.ctaHeading}
          className="px-4 py-12 sm:px-6 md:py-16"
          style={{ borderTop: "1px solid var(--hairline)" }}
        >
          <div className="mx-auto max-w-6xl">
            <div className="lunaria-card flex flex-col items-start justify-between gap-5 rounded-2xl p-5 sm:p-8 md:flex-row md:items-center">
              <h2 className="heading-4 max-w-[520px] text-[var(--text-primary)]">
                {copy.footer.ctaHeading}
              </h2>
              <a
                href="#download"
                className="btn-primary button-md inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-3 text-center no-underline md:w-auto"
              >
                <span>{ctaLabel}</span>
                <ArrowDown size={18} aria-hidden="true" />
              </a>
            </div>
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
        fontWeight={600}
        monoFamily="var(--font-mono)"
        dotGap={6}
        radius={84}
        crop={0.2}
        grain={0.45}
        height="clamp(400px, 44vw, 560px)"
        className="border-t border-[var(--hairline)]"
      />
    </>
  );
}
