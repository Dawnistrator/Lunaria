import React from "react";
import {
  ChevronLeft,
  ChevronRight,
  Menu,
  Minus,
  Power,
  RefreshCw,
  Search,
  Square,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { winControls } from "@/lib/tauri";
import { cn } from "@/lib/utils";

interface TitlebarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onGoBack: () => void;
  onGoForward: () => void;
  scanning: boolean;
  minimizeToTray: boolean;
  onRescan: () => void;
  onCloseToTray: () => void;
  onCloseWindow: () => void;
}

export function Titlebar({
  searchQuery,
  onSearchChange,
  searchInputRef,
  sidebarCollapsed,
  onToggleSidebar,
  canGoBack,
  canGoForward,
  onGoBack,
  onGoForward,
  scanning,
  minimizeToTray,
  onRescan,
  onCloseToTray,
  onCloseWindow,
}: TitlebarProps) {
  return (
    <header
      data-tauri-drag-region
      className="grid h-14 shrink-0 grid-cols-[var(--sidebar-width)_minmax(0,1fr)_auto] items-center border-b border-[var(--line)] bg-[var(--panel-bg)] transition-[grid-template-columns] duration-200 ease-out"
    >
      {/* Sidebar Toggle and Brand */}
      <div
        className={cn(
          "flex h-full min-w-0 items-center border-r border-[var(--line)]",
          sidebarCollapsed ? "justify-center px-0" : "gap-2.5 px-3.5",
        )}
        data-tauri-drag-region
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
          aria-expanded={!sidebarCollapsed}
          aria-controls="main-navigation"
          className="size-9 shrink-0 rounded-xl"
        >
          <Menu aria-hidden="true" className="size-[18px]" />
        </Button>
        {!sidebarCollapsed && (
          <>
            <svg
              className="size-7 shrink-0 rounded-[7px]"
              viewBox="0 0 108 108"
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="1.5"
                y="1.5"
                width="105"
                height="105"
                rx="22.5"
                fill="var(--accent-fill)"
                stroke="#f2f0f526"
                strokeWidth="3"
              />
              <path
                fill="#f2f0f5"
                d="M 27.43 23 H 33.33 A 4.43 4.43 0 0 1 37.76 27.43 V 64.33 A 5.9 5.9 0 0 0 43.67 70.24 H 80.57 A 4.43 4.43 0 0 1 85 74.67 V 80.57 A 4.43 4.43 0 0 1 80.57 85 H 27.43 A 4.43 4.43 0 0 1 23 80.57 V 27.43 A 4.43 4.43 0 0 1 27.43 23 Z M 82.27 46.44 A 17.71 17.71 0 1 1 67.14 24.6 A 13.29 13.29 0 1 0 82.27 46.44 Z M 70.24 39.98 A 4.06 4.06 0 1 1 78.36 39.98 A 4.06 4.06 0 1 1 70.24 39.98 Z"
              />
            </svg>
            <span className="truncate text-[17px] font-bold tracking-tight text-[var(--text-primary)]" data-tauri-drag-region>
              Lunaria
            </span>
          </>
        )}
      </div>

      {/* Navigation and Search */}
      <div className="flex min-w-0 items-center gap-0.5 px-3" data-tauri-drag-region>
        <Button type="button" variant="ghost" size="icon" onClick={onGoBack} disabled={!canGoBack} aria-label="Go back" className="shrink-0">
          <ChevronLeft aria-hidden="true" className="size-[18px]" />
        </Button>
        <Button type="button" variant="ghost" size="icon" onClick={onGoForward} disabled={!canGoForward} aria-label="Go forward" className="shrink-0">
          <ChevronRight aria-hidden="true" className="size-[18px]" />
        </Button>
        <Button type="button" variant="ghost" size="icon" onClick={onRescan} disabled={scanning} aria-label="Rescan Library" className="shrink-0">
          <RefreshCw aria-hidden="true" className={cn("size-4", scanning && "motion-safe:animate-spin text-[var(--accent)]")} />
        </Button>
        <div className="relative ml-2 w-full max-w-[35rem] min-w-0">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            ref={searchInputRef}
            type="search"
            aria-label="Search library"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search tracks, albums or artists"
            className="h-9 w-full appearance-none rounded-full border border-[var(--line)] bg-white/[0.045] pl-10 pr-14 text-[13px] text-[var(--text-primary)] transition-colors placeholder:text-[var(--text-muted)] hover:bg-white/[0.07] focus:border-[var(--accent)]/50 focus:bg-white/[0.06] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery.length > 0 ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-[var(--text-muted)] transition hover:bg-white/10 hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X aria-hidden="true" className="size-3.5" />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-[var(--line)] bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)] min-[1140px]:block">
              Ctrl K
            </kbd>
          )}
        </div>
      </div>

      {/* Right Window Controls */}
      <div className="flex items-center justify-self-end gap-0.5 pr-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onCloseToTray}
              aria-label="Send to tray"
              className="h-8 w-9 rounded-lg cursor-pointer"
            >
              <Power className="size-3.5 text-[var(--accent)]" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Keep playing in the system tray</TooltipContent>
        </Tooltip>

        <div className="ml-1 flex items-center gap-0.5 border-l border-[var(--line)] pl-2">
          <button
            type="button"
            onClick={() => void winControls.minimize()}
            aria-label="Minimize"
            className="inline-flex h-8 w-9 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Minus className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void winControls.toggleMaximize()}
            aria-label="Maximize or Restore"
            className="inline-flex h-8 w-9 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Square className="size-3" />
          </button>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onCloseWindow}
                aria-label={minimizeToTray ? "Close to system tray" : "Quit Lunaria Eclipse"}
                className="inline-flex h-8 w-9 items-center justify-center rounded-lg text-slate-300 transition hover:bg-rose-500/80 hover:text-white cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {minimizeToTray ? "Close to system tray" : "Quit Lunaria Eclipse"}
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}
