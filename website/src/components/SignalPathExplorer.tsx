"use client";

import React, { useRef, useState } from "react";
import { useAppPreferences } from "@/components/Providers";
import type { SignalStage } from "@/lib/i18n";

type SignalMode = "dsp" | "purist";
const SIGNAL_MODES: readonly SignalMode[] = ["dsp", "purist"];

export function SignalPathExplorer() {
  const { copy } = useAppPreferences();
  const [mode, setMode] = useState<SignalMode>("dsp");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const currentMode = copy.signal.modes[mode];
  const [source, decoder, processor, output] = currentMode.stages;

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (event.key === "ArrowRight") {
      nextIdx = (idx + 1) % SIGNAL_MODES.length;
    } else if (event.key === "ArrowLeft") {
      nextIdx = (idx - 1 + SIGNAL_MODES.length) % SIGNAL_MODES.length;
    } else if (event.key === "Home") {
      nextIdx = 0;
    } else if (event.key === "End") {
      nextIdx = SIGNAL_MODES.length - 1;
    }
    if (nextIdx === null) return;
    event.preventDefault();
    setMode(SIGNAL_MODES[nextIdx]);
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <section id="signal-path" className="rule-top">
      <div className="wrap py-14 md:py-20">
        <p className="kicker">{copy.signal.sectionLabel}</p>
        <h2 className="heading-2 mt-4 max-w-[18em] text-[var(--text-primary)]">
          {copy.signal.heading}
        </h2>
        <p className="lead mt-5 max-w-[46em] text-[var(--text-secondary)]">{copy.signal.lead}</p>

        <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
          <div
            role="tablist"
            aria-label={copy.signal.modeLabel}
            className="inline-flex flex-wrap rounded-full p-1"
            style={{ border: "2px solid var(--ink)" }}
          >
            {SIGNAL_MODES.map((item, idx) => {
              const selected = mode === item;
              return (
                <button
                  key={item}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  id={`signal-tab-${item}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="signal-panel"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setMode(item)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className="button-sm min-h-11 rounded-full px-4 py-2 text-center transition-colors duration-200 sm:px-5"
                  style={{
                    backgroundColor: selected ? "var(--ink)" : "transparent",
                    color: selected ? "var(--on-ink)" : "var(--text-secondary)",
                  }}
                >
                  {copy.signal.modes[item].tabLabel}
                </button>
              );
            })}
          </div>
          <p className="body-6 max-w-[40em] text-[var(--text-muted)]">{currentMode.summary}</p>
        </div>

        {/* One manga page: four panels, read left to right, then the wide closing panel. */}
        <div
          id="signal-panel"
          role="tabpanel"
          aria-labelledby={`signal-tab-${mode}`}
          className="mt-8 grid gap-3.5 md:grid-cols-2 lg:grid-cols-6"
        >
          <TonePanel stage={source} className="lg:col-span-2" />
          <TonePanel stage={decoder} className="lg:col-span-2" />
          <BurstPanel stage={processor} shout={currentMode.shout} className="md:col-span-2 lg:col-span-2" />
          <OutputPanel stage={output} bubble={currentMode.bubble} className="md:col-span-2 lg:col-span-6" />
        </div>
      </div>
    </section>
  );
}

function PanelTag({ stage, light = false }: { stage: SignalStage; light?: boolean }) {
  return (
    <h3
      className="mono-tabular relative self-start px-2.5 py-1.5 text-xs font-bold tracking-[0.14em] uppercase"
      style={{
        backgroundColor: light ? "var(--moon)" : "var(--ink)",
        color: light ? "var(--bubble-ink)" : "var(--on-ink)",
      }}
    >
      {stage.step} · {stage.label}
    </h3>
  );
}

function Caption({ children, light = false, className = "" }: { children: React.ReactNode; light?: boolean; className?: string }) {
  return (
    <p
      className={`body-6 relative px-3.5 py-3 ${className}`}
      style={{
        backgroundColor: light ? "var(--moon)" : "var(--surface)",
        color: light ? "var(--bubble-ink)" : "var(--text-primary)",
        border: `2px solid ${light ? "var(--bubble-ink)" : "var(--ink)"}`,
      }}
    >
      {children}
    </p>
  );
}

function TonePanel({ stage, className }: { stage: SignalStage; className: string }) {
  return (
    <article className={`ink-card relative flex min-h-[17rem] flex-col justify-between gap-6 sm:min-h-[22rem] overflow-hidden p-4 sm:p-5 ${className}`}>
      {/* Screentone that thickens toward the bottom of the panel. */}
      <div
        aria-hidden="true"
        className="tone absolute inset-0 text-[var(--tone)] [mask-image:linear-gradient(to_bottom,transparent_20%,#000_75%)]"
      />
      <PanelTag stage={stage} />
      <p className="relative font-serif text-[clamp(1.5rem,1.2rem+1vw,2rem)] leading-[1.1] tracking-[-0.01em] text-[var(--text-primary)]">
        {stage.spec}
      </p>
      <Caption>{stage.detail}</Caption>
    </article>
  );
}

function BurstPanel({ stage, shout, className }: { stage: SignalStage; shout: string; className: string }) {
  return (
    <article className={`ink-card relative flex min-h-[17rem] flex-col justify-between gap-6 sm:min-h-[22rem] overflow-hidden p-4 sm:p-5 ${className}`}>
      <div aria-hidden="true" className="burst absolute -inset-[40%] text-[var(--tone)]" />
      <PanelTag stage={stage} />
      <div className="relative flex flex-col items-center gap-2 text-center">
        <p
          className="rounded-[50%] px-6 py-4 font-serif text-[clamp(1.75rem,1.4rem+1.2vw,2.5rem)] leading-none italic"
          style={{
            backgroundColor: "var(--surface)",
            color: "var(--text-primary)",
            border: "3px solid var(--ink)",
          }}
        >
          {shout}
        </p>
        <p className="mono-tabular px-2 text-xs text-[var(--text-secondary)]" style={{ backgroundColor: "var(--surface)" }}>
          {stage.spec}
        </p>
      </div>
      <Caption>{stage.detail}</Caption>
    </article>
  );
}

function OutputPanel({ stage, bubble, className }: { stage: SignalStage; bubble: string; className: string }) {
  return (
    <article
      className={`relative flex min-h-[22rem] flex-col gap-5 overflow-hidden p-4 sm:p-5 lg:min-h-[24rem] ${className}`}
      style={{
        backgroundColor: "var(--lunar-indigo)",
        color: "var(--moon)",
        border: "3px solid var(--ink)",
      }}
    >
      <div
        aria-hidden="true"
        className="tone absolute inset-y-0 right-0 w-[55%] text-[rgba(244,246,252,0.22)]"
      />
      <PanelTag stage={stage} light />

      <div className="relative flex flex-col gap-5 lg:max-w-[52%]">
        <p className="speech self-start text-lg sm:ml-[6%] sm:text-xl" style={{ "--tail-x": "70%", "--tail-rotate": "45deg" } as React.CSSProperties}>
          {bubble}
        </p>
        <p className="mono-tabular text-xs tracking-[0.08em] text-[rgba(244,246,252,0.85)]">
          {stage.spec}
        </p>
        <Caption light>{stage.detail}</Caption>
      </div>

      <img
        src="/mascot/lunaria-mendengarkan.svg"
        alt=""
        aria-hidden="true"
        width={1106}
        height={1247}
        loading="lazy"
        decoding="async"
        className="pointer-events-none relative -mb-8 ml-auto h-auto w-[62%] max-w-[300px] select-none sm:w-[46%] lg:absolute lg:right-[3%] lg:bottom-[-9%] lg:mb-0 lg:w-[34%] lg:max-w-[400px]"
      />
    </article>
  );
}
