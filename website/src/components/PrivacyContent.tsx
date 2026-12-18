"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useAppPreferences } from "@/components/Providers";

export function PrivacyContent() {
  const { copy } = useAppPreferences();

  return (
    <div className="flex min-h-dvh flex-col">
      <Navbar isSubPage />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <div className="wrap max-w-[52rem] py-10 md:py-16">
          <Link
            href="/"
            className="button-sm inline-flex min-h-11 items-center gap-2 text-[var(--accent)] underline decoration-2 underline-offset-4"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>{copy.privacyPage.backHome}</span>
          </Link>

          <h1 className="heading-1 mt-6 text-[var(--text-primary)]">
            {copy.privacyPage.title}
          </h1>
          <p className="title-2 mt-3 text-[var(--text-secondary)]">
            {copy.privacyPage.subtitle}
          </p>
          <p className="caption-2 mono-tabular mt-2 text-[var(--text-muted)]">
            {copy.privacyPage.updated}
          </p>

          <div className="mt-8 sm:mt-10" style={{ borderTop: "3px solid var(--ink)" }}>
            {copy.privacyPage.sections.map((section) => (
              <article
                key={section.heading}
                className="min-w-0 py-6"
                style={{ borderBottom: "1px solid var(--ink)" }}
              >
                <h2 className="heading-5 text-[var(--text-primary)]">
                  {section.heading}
                </h2>
                <p className="body-3 mt-3 break-words text-[var(--text-secondary)]">
                  {section.body}
                </p>
              </article>
            ))}
          </div>
        </div>
      </main>
      <Footer hideFinalCta />
    </div>
  );
}
