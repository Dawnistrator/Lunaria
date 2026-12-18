"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy, ShieldCheck } from "@phosphor-icons/react";
import { useAppPreferences } from "@/components/Providers";

interface PrivacyProofProps {
  latestTag?: string;
}

export function PrivacyProof({ latestTag = "v1.1.0" }: PrivacyProofProps) {
  const { copy } = useAppPreferences();
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const verifyCommand = copy.privacy.verifyCommand.replace(/v\d+\.\d+\.\d+/, latestTag);

  const handleCopy = async () => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    try {
      await navigator.clipboard.writeText(verifyCommand);
      setCopyStatus("copied");
      copyTimerRef.current = window.setTimeout(() => setCopyStatus("idle"), 2200);
    } catch {
      setCopyStatus("failed");
      copyTimerRef.current = window.setTimeout(() => setCopyStatus("idle"), 3000);
    }
  };

  const liveAnnouncement =
    copyStatus === "copied"
      ? copy.privacy.copiedCmd
      : copyStatus === "failed"
        ? copy.privacy.copyFailed
        : "";

  return (
    <section id="privacy" className="rule-top">
      <div className="wrap grid gap-x-16 gap-y-10 py-14 md:grid-cols-12 md:items-start md:py-20">
        <div className="min-w-0 md:col-span-7">
          <p className="kicker">{copy.privacy.sectionLabel}</p>
          <h2 className="heading-2 mt-4 max-w-[16em] text-[var(--text-primary)]">
            {copy.privacy.heading}
          </h2>
          <p className="lead mt-5 max-w-[40em] text-[var(--text-secondary)]">
            {copy.privacy.body}
          </p>

          <div className="mt-8">
            <p className="body-5 text-[var(--text-primary)]">{copy.privacy.verifyLabel}</p>
            <div className="ink-card mt-3 flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between">
              <code className="mono-tabular min-w-0 flex-1 px-2 py-1 text-sm break-words [overflow-wrap:anywhere] text-[var(--text-primary)]">
                <span aria-hidden="true" className="mr-2 text-[var(--text-muted)]">
                  $
                </span>
                {verifyCommand}
              </code>
              <button
                type="button"
                onClick={handleCopy}
                className="btn-secondary button-sm inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 px-4 py-2 lg:w-auto"
              >
                {copyStatus === "copied" ? (
                  <Check size={16} aria-hidden="true" className="text-[var(--accent)]" />
                ) : (
                  <Copy size={16} aria-hidden="true" />
                )}
                <span>
                  {copyStatus === "copied"
                    ? copy.privacy.copiedCmd
                    : copyStatus === "failed"
                      ? copy.privacy.copyFailed
                      : copy.privacy.copyCmd}
                </span>
              </button>
              <span role="status" aria-live="polite" className="sr-only">
                {liveAnnouncement}
              </span>
            </div>
          </div>

          <div className="mt-6">
            <Link
              href="/privacy"
              className="button-sm inline-flex min-h-11 items-center text-[var(--accent)] underline decoration-2 underline-offset-4 hover:decoration-[3px]"
            >
              {copy.privacy.policyLink}
            </Link>
          </div>
        </div>

        <aside className="ink-card min-w-0 p-5 sm:p-6 md:col-span-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <ShieldCheck size={22} aria-hidden="true" className="shrink-0 text-[var(--accent)]" />
            <h3 className="heading-5 min-w-0 text-[var(--text-primary)]">
              {copy.privacy.checklistTitle}
            </h3>
          </div>

          <ul className="mt-4" style={{ borderTop: "2px solid var(--ink)" }}>
            {copy.privacy.checklist.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 py-3 text-[var(--text-secondary)]"
                style={{ borderBottom: "1px solid var(--hairline-strong)" }}
              >
                <Check
                  size={16}
                  weight="bold"
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 text-[var(--accent)]"
                />
                <span className="mono-tabular min-w-0 flex-1 text-[0.8125rem] leading-relaxed break-words [overflow-wrap:anywhere]">
                  {item}
                </span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </section>
  );
}
