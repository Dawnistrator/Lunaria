"use client";

import React from "react";
import { Plus } from "@phosphor-icons/react";
import { useAppPreferences } from "@/components/Providers";

export function FaqSection() {
  const { copy } = useAppPreferences();

  return (
    <section id="faq" className="rule-top">
      <div className="wrap grid gap-x-16 gap-y-8 py-14 md:py-20 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 self-start lg:sticky lg:top-28 lg:col-span-4">
          <p className="kicker">{copy.faq.sectionLabel}</p>
          <h2 className="heading-2 text-[var(--text-primary)]">{copy.faq.heading}</h2>
        </div>

        <div className="min-w-0 lg:col-span-8" style={{ borderTop: "2px solid var(--ink)" }}>
          {copy.faq.items.map((item, idx) => (
            <details
              key={item.question}
              open={idx === 0}
              className="group"
              style={{ borderBottom: "1px solid var(--ink)" }}
            >
              <summary className="flex min-h-14 w-full list-none items-baseline gap-3 py-4 text-left text-[var(--text-primary)] transition-colors duration-200 hover:text-[var(--accent)] [&::-webkit-details-marker]:hidden">
                <span aria-hidden="true" className="mono-tabular w-7 shrink-0 text-xs text-[var(--text-muted)]">
                  B{idx + 1}
                </span>
                <span className="flex-1 font-serif text-[1.25rem] leading-snug sm:text-[1.375rem]">
                  {item.question}
                </span>
                <span
                  aria-hidden="true"
                  className="shrink-0 self-center text-[var(--text-muted)] transition-transform duration-300 group-open:rotate-45"
                  style={{ transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)" }}
                >
                  <Plus size={20} weight="bold" />
                </span>
              </summary>

              <div className="pb-5 pl-10 sm:pr-10">
                <p className="body-3 break-words text-[var(--text-secondary)]">{item.answer}</p>
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
