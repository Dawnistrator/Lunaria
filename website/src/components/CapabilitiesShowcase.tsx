"use client";

import React from "react";
import { useAppPreferences } from "@/components/Providers";

/** Track numbers continue from the signal path, which is track 01. */
const FIRST_TRACK = 2;

export function CapabilitiesShowcase() {
  const { copy } = useAppPreferences();
  const { sectionLabel, heading, lead, tracks } = copy.capabilities;

  return (
    <section id="capabilities" className="rule-top">
      <div className="wrap grid gap-x-16 gap-y-10 py-14 md:py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-4 self-start lg:sticky lg:top-28">
          <p className="kicker">{sectionLabel}</p>
          <h2 className="heading-2 text-[var(--text-primary)]">{heading}</h2>
          <p className="lead text-[var(--text-secondary)]">{lead}</p>
        </div>

        {/* A tracklist: number, title, dotted leader, and the spec where the running time would be. */}
        <ol className="min-w-0" style={{ borderTop: "2px solid var(--ink)" }}>
          {tracks.map((track, idx) => (
            <li
              key={track.id}
              className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-2 py-5 sm:grid-cols-[2.75rem_minmax(0,1fr)] sm:py-6"
              style={{ borderBottom: "1px solid var(--ink)" }}
            >
              <span aria-hidden="true" className="mono-tabular pt-2 text-[0.8125rem] text-[var(--text-muted)]">
                {String(idx + FIRST_TRACK).padStart(2, "0")}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
                  <h3 className="heading-5 text-[var(--text-primary)]">{track.title}</h3>
                  <span aria-hidden="true" className="lead-dots hidden sm:block" />
                  <span className="mono-tabular text-[0.8125rem] whitespace-nowrap text-[var(--text-secondary)]">
                    {track.tag}
                  </span>
                </div>
                <p className="body-6 mt-2.5 max-w-[44em] text-[var(--text-secondary)]">{track.detail}</p>
                <ul className="mono-tabular mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
                  {track.specs.map((spec) => (
                    <li key={spec}>
                      <span aria-hidden="true" className="mr-1.5">
                        +
                      </span>
                      {spec}
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
