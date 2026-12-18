"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { List, Moon, Sun, X } from "@phosphor-icons/react";
import { LunariaMark } from "@/components/LunariaMark";
import { useAppPreferences } from "@/components/Providers";

interface NavbarProps {
  isSubPage?: boolean;
  latestTag?: string;
}

function supportsNativePopover(): boolean {
  return typeof HTMLElement !== "undefined" && Object.hasOwn(HTMLElement.prototype, "popover");
}

export function Navbar({ isSubPage = false, latestTag = "v1.1.0" }: NavbarProps) {
  const { theme, toggleTheme, locale, setLocale, copy } = useAppPreferences();
  const [menuOpen, setMenuOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const mobileCtaLabel = copy.hero.primaryCta.replace(/v\d+\.\d+\.\d+/, latestTag);

  const navItems = isSubPage
    ? [{ href: "/", label: copy.privacyPage.backHome }]
    : [
        { href: "#signal-path", label: copy.nav.signalPath },
        { href: "#capabilities", label: copy.nav.features },
        { href: "#privacy", label: copy.nav.privacy },
        { href: "#editions", label: copy.nav.editions },
        { href: "#download", label: copy.nav.download },
        { href: "#faq", label: copy.nav.faq },
      ];

  const closeMenu = useCallback(() => {
    const panel = panelRef.current;
    if (panel && supportsNativePopover() && panel.matches(":popover-open")) {
      panel.hidePopover();
    }
    setMenuOpen(false);
  }, []);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    const handleToggle = (event: Event) => {
      const toggleEvent = event as ToggleEvent;
      setMenuOpen(toggleEvent.newState === "open");
    };

    panel.addEventListener("toggle", handleToggle);

    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    const handleViewportChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        closeMenu();
      }
    };
    desktopQuery.addEventListener("change", handleViewportChange);

    return () => {
      panel.removeEventListener("toggle", handleToggle);
      desktopQuery.removeEventListener("change", handleViewportChange);
    };
  }, [closeMenu]);

  useEffect(() => {
    if (!menuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMenu();
        triggerRef.current?.focus();
      }
    };

    const handleFocusOut = (event: FocusEvent) => {
      const nextTarget = event.relatedTarget as Node | null;
      if (!nextTarget) return;
      if (panelRef.current?.contains(nextTarget) || triggerRef.current?.contains(nextTarget)) {
        return;
      }
      closeMenu();
    };

    window.addEventListener("keydown", handleKeyDown);
    const panel = panelRef.current;
    panel?.addEventListener("focusout", handleFocusOut);

    if (!supportsNativePopover()) {
      const handlePointerDown = (event: PointerEvent) => {
        const target = event.target as Node | null;
        if (!target) return;
        if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) {
          return;
        }
        setMenuOpen(false);
      };
      document.addEventListener("pointerdown", handlePointerDown);
      return () => {
        window.removeEventListener("keydown", handleKeyDown);
        panel?.removeEventListener("focusout", handleFocusOut);
        document.removeEventListener("pointerdown", handlePointerDown);
      };
    }

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      panel?.removeEventListener("focusout", handleFocusOut);
    };
  }, [menuOpen, closeMenu]);

  const handleMenuButtonClick = () => {
    if (supportsNativePopover()) {
      return;
    }
    setMenuOpen((prev) => !prev);
  };

  const languageSwitch = (extraClass: string) => (
    <div
      role="group"
      aria-label={copy.nav.languageLabel}
      className={`items-center rounded-full p-0.5 ${extraClass}`}
      style={{ border: "2px solid var(--ink)" }}
    >
      {(["en", "id"] as const).map((lang) => {
        const active = locale === lang;
        return (
          <button
            key={lang}
            type="button"
            lang={lang}
            aria-label={copy.nav.langNames[lang]}
            onClick={() => setLocale(lang)}
            aria-pressed={active}
            className="mono-tabular inline-flex min-h-10 min-w-10 items-center justify-center rounded-full px-2.5 text-xs font-bold uppercase tracking-[0.08em] transition-colors duration-200 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
            style={{
              backgroundColor: active ? "var(--ink)" : "transparent",
              color: active ? "var(--on-ink)" : "var(--text-secondary)",
            }}
          >
            {lang}
          </button>
        );
      })}
    </div>
  );

  return (
    <>
      {/* The booklet strip: catalog number and edition line, printed above the masthead. */}
      <div className="kicker text-[0.6875rem] sm:text-xs" style={{ color: "var(--text-secondary)" }}>
        <div className="wrap flex flex-wrap justify-between gap-x-6 gap-y-0.5 py-2">
          <span>{copy.nav.stripLeft}</span>
          <span className="hidden sm:inline">{copy.nav.stripRight.replace("{tag}", latestTag)}</span>
        </div>
      </div>

      <header
        className="site-header sticky top-0 z-40 backdrop-blur-md"
        style={{
          backgroundColor: "var(--surface-nav)",
          borderTop: "1px solid var(--ink)",
          borderBottom: "3px solid var(--ink)",
        }}
      >
        <nav
          aria-label={copy.nav.primaryNavLabel}
          className="wrap flex min-h-16 items-center justify-between gap-x-5 gap-y-2 py-2"
        >
          <Link
            href="/"
            aria-current={!isSubPage ? "page" : undefined}
            className="flex min-h-11 shrink-0 items-center gap-2.5 text-inherit no-underline"
          >
            <LunariaMark className="h-9 w-9 shrink-0 rounded-[9px]" />
            <span className="font-serif text-[1.625rem] leading-none font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              Lunaria
            </span>
          </Link>

          <ul className="hidden min-w-0 flex-1 flex-wrap items-center gap-x-5 lg:flex xl:gap-x-6">
            {navItems.map((item, idx) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="body-5 group inline-flex min-h-11 items-center whitespace-nowrap text-[var(--text-primary)] no-underline"
                >
                  {/* One inline run, so the track number and the label share a baseline. */}
                  <span>
                    {!isSubPage && (
                      <span aria-hidden="true" className="mono-tabular mr-1.5 text-xs text-[var(--text-muted)]">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                    )}
                    <span className="decoration-2 underline-offset-[6px] group-hover:underline">
                      {item.label}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="flex min-w-0 items-center gap-2">
            {languageSwitch("hidden sm:flex")}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? copy.nav.themeToLight : copy.nav.themeToDark}
              className="btn-secondary flex h-11 w-11 shrink-0 items-center justify-center"
            >
              {theme === "dark" ? (
                <Sun size={18} aria-hidden="true" />
              ) : (
                <Moon size={18} aria-hidden="true" />
              )}
            </button>

            {!isSubPage && (
              <a
                href="#download"
                className="btn-primary button-sm hidden min-h-11 shrink-0 items-center whitespace-nowrap px-5 py-2 no-underline md:inline-flex"
              >
                {copy.nav.downloadCta}
              </a>
            )}

            <button
              ref={triggerRef}
              type="button"
              onClick={handleMenuButtonClick}
              popoverTarget="mobile-nav-panel"
              popoverTargetAction="toggle"
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-panel"
              className="nav-menu-trigger btn-secondary button-sm flex min-h-11 shrink-0 items-center gap-1.5 px-4 lg:hidden"
            >
              {menuOpen ? (
                <X size={18} aria-hidden="true" />
              ) : (
                <List size={18} aria-hidden="true" />
              )}
              <span>{menuOpen ? copy.nav.menuClose : copy.nav.menuOpen}</span>
            </button>

            <div
              ref={panelRef}
              id="mobile-nav-panel"
              popover="auto"
              data-fallback-open={menuOpen ? "true" : "false"}
              className="nav-menu-panel p-3.5 backdrop-blur-lg sm:p-4 lg:hidden"
              style={{
                backgroundColor: "var(--surface-menu)",
                border: "3px solid var(--ink)",
              }}
            >
              <div className="flex flex-col gap-1.5">
                <ul className="flex flex-col">
                  {navItems.map((item, idx) => (
                    <li key={item.href} style={{ borderBottom: "1px solid var(--hairline-strong)" }}>
                      <Link
                        href={item.href}
                        onClick={closeMenu}
                        className="flex min-h-12 items-center px-1 py-2 text-[var(--text-primary)] no-underline hover:text-[var(--accent)]"
                      >
                        <span>
                          {!isSubPage && (
                            <span aria-hidden="true" className="mono-tabular mr-3 text-xs text-[var(--text-muted)]">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                          )}
                          <span className="font-serif text-xl">{item.label}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>

                <div className="mt-2 flex items-center justify-between gap-3 pt-2 sm:hidden">
                  <span className="body-5 text-[var(--text-secondary)]">
                    {copy.nav.languageLabel}
                  </span>
                  {languageSwitch("flex")}
                </div>

                {!isSubPage && (
                  <a
                    href="#download"
                    onClick={closeMenu}
                    className="btn-primary button-md mt-3 flex min-h-12 w-full items-center justify-center px-4 py-3 text-center no-underline md:hidden"
                  >
                    {mobileCtaLabel}
                  </a>
                )}
              </div>
            </div>
          </div>
        </nav>
      </header>
    </>
  );
}
