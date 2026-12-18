"use client";

import React, {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { dictionaries, type Copy, type Locale } from "@/lib/i18n";

export type ThemeMode = "dark" | "light";

interface AppPreferencesContextValue {
  /** The scheme on screen: the pinned one, or the system's when nothing is pinned. */
  theme: ThemeMode;
  toggleTheme: () => void;
  locale: Locale;
  setLocale: (locale: Locale) => void;
  copy: Copy;
}

const AppPreferencesContext = createContext<AppPreferencesContextValue | null>(null);

const THEME_STORAGE_KEY = "lunaria-web-theme";
const LOCALE_STORAGE_KEY = "lunaria-web-locale";
const DARK_QUERY = "(prefers-color-scheme: dark)";

function parseTheme(value: string | null): ThemeMode | null {
  return value === "light" || value === "dark" ? value : null;
}

function applyPinnedTheme(pinned: ThemeMode | null) {
  if (pinned) {
    document.documentElement.setAttribute("data-theme", pinned);
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [pinnedTheme, setPinnedTheme] = useState<ThemeMode | null>(null);
  const [systemTheme, setSystemTheme] = useState<ThemeMode>("light");
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    const darkQuery = window.matchMedia(DARK_QUERY);
    setSystemTheme(darkQuery.matches ? "dark" : "light");
    const handleSchemeChange = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? "dark" : "light");
    };
    darkQuery.addEventListener("change", handleSchemeChange);

    try {
      setPinnedTheme(parseTheme(window.localStorage.getItem(THEME_STORAGE_KEY)));

      const savedLocale = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (savedLocale === "id" || savedLocale === "en") {
        setLocaleState(savedLocale);
        document.documentElement.lang = savedLocale;
      }
    } catch {
      // Storage can be blocked. The page then follows the system scheme.
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY) {
        const nextPinned = parseTheme(event.newValue);
        setPinnedTheme(nextPinned);
        applyPinnedTheme(nextPinned);
      } else if (event.key === LOCALE_STORAGE_KEY) {
        const nextLocale: Locale = event.newValue === "id" ? "id" : "en";
        setLocaleState(nextLocale);
        document.documentElement.lang = nextLocale;
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      darkQuery.removeEventListener("change", handleSchemeChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const theme: ThemeMode = pinnedTheme ?? systemTheme;

  // Switch to the opposite of what is on screen. Landing back on the system scheme clears
  // the pin, so the page follows the system again; a different scheme is stored as is.
  const toggleTheme = useCallback(() => {
    const system: ThemeMode = window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
    const target: ThemeMode = (pinnedTheme ?? system) === "dark" ? "light" : "dark";
    const nextPinned = target === system ? null : target;
    setPinnedTheme(nextPinned);
    applyPinnedTheme(nextPinned);
    try {
      if (nextPinned) {
        window.localStorage.setItem(THEME_STORAGE_KEY, nextPinned);
      } else {
        window.localStorage.removeItem(THEME_STORAGE_KEY);
      }
    } catch {
      // Ignore storage failures in private sessions
    }
  }, [pinnedTheme]);

  const setLocale = useCallback((nextLocale: Locale) => {
    setLocaleState(nextLocale);
    document.documentElement.lang = nextLocale;
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, nextLocale);
    } catch {
      // Ignore storage failures in private sessions
    }
  }, []);

  const value = useMemo<AppPreferencesContextValue>(
    () => ({
      theme,
      toggleTheme,
      locale,
      setLocale,
      copy: dictionaries[locale],
    }),
    [theme, toggleTheme, locale, setLocale],
  );

  return <AppPreferencesContext value={value}>{children}</AppPreferencesContext>;
}

export function useAppPreferences(): AppPreferencesContextValue {
  const ctx = use(AppPreferencesContext);
  if (!ctx) {
    throw new Error("useAppPreferences must be used within Providers");
  }
  return ctx;
}
