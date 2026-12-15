import React from "react";
import { motion } from "framer-motion";
import {
  AudioWaveform,
  FolderOpen,
  FolderPlus,
  Home,
  Library,
  ListMusic,
  Music2,
  Settings,
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type NavView = "home" | "library" | "folders" | "equalizer" | "queue" | "settings";

interface SidebarProps {
  activeView: NavView;
  collapsed: boolean;
  onSelectView: (v: NavView) => void;
  trackCount: number;
  folderCount: number;
  queueCount: number;
  onAddFolder: () => void;
  onOpenFiles: () => void;
}

function SidebarTooltip({
  collapsed,
  label,
  children,
}: {
  collapsed: boolean;
  label: string;
  children: React.ReactElement;
}) {
  if (!collapsed) return children;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={10}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

export function Sidebar({
  activeView,
  collapsed,
  onSelectView,
  trackCount,
  folderCount,
  queueCount,
  onAddFolder,
  onOpenFiles,
}: SidebarProps) {
  const navItems: {
    id: NavView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: "home", label: "Home", icon: Home },
    { id: "library", label: "Library", icon: Library, badge: trackCount },
    { id: "folders", label: "Folders", icon: FolderOpen, badge: folderCount },
    { id: "equalizer", label: "Equalizer & DSP", icon: AudioWaveform },
    { id: "queue", label: "Queue", icon: ListMusic, badge: queueCount },
  ];
  const itemLayout = collapsed
    ? "mx-auto size-10 justify-center rounded-xl"
    : "h-10 w-full justify-start gap-3 px-3 rounded-xl";

  return (
    <aside
      className={cn(
        "flex w-[var(--sidebar-width)] shrink-0 flex-col overflow-x-hidden overflow-y-auto border-r border-[var(--line)] bg-[var(--panel-bg)] py-3 transition-[width] duration-200 ease-out",
        collapsed ? "px-2" : "px-3",
      )}
    >
      <nav id="main-navigation" aria-label="Main navigation" className="flex min-h-full flex-col gap-3">
        <div className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <SidebarTooltip key={item.id} collapsed={collapsed} label={item.label}>
                <button
                  type="button"
                  aria-label={item.label}
                  aria-current={active ? "page" : undefined}
                  onClick={() => onSelectView(item.id)}
                  className={cn(
                    "relative flex items-center text-left text-[13.5px] transition-colors cursor-pointer",
                    itemLayout,
                    active
                      ? "font-semibold text-[var(--text-primary)]"
                      : "text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-white",
                  )}
                >
                  {active && (
                    <motion.div
                      layoutId="active-nav-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="pointer-events-none absolute inset-0 rounded-xl bg-[var(--active-surface)]"
                    />
                  )}
                  <Icon className="relative z-10 size-[18px] shrink-0" />
                  {!collapsed && <span className="relative z-10 min-w-0 flex-1 truncate">{item.label}</span>}
                  {!collapsed && typeof item.badge === "number" && item.badge > 0 && (
                    <span className="mono-tabular relative z-10 text-[11px] text-[var(--text-muted)]">
                      {item.badge}
                    </span>
                  )}
                </button>
              </SidebarTooltip>
            );
          })}
        </div>

        <div className="space-y-1 border-t border-[var(--line)] pt-3">
          <SidebarTooltip collapsed={collapsed} label="Add music folder">
            <button
              type="button"
              onClick={onAddFolder}
              aria-label="Add music folder"
              className={cn(
                "flex items-center text-left text-[13px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-white cursor-pointer",
                itemLayout,
              )}
            >
              <FolderPlus className="size-[18px] shrink-0" />
              {!collapsed && <span className="truncate">Add music folder</span>}
            </button>
          </SidebarTooltip>
          <SidebarTooltip collapsed={collapsed} label="Open audio files">
            <button
              type="button"
              onClick={onOpenFiles}
              aria-label="Open audio files"
              className={cn(
                "flex items-center text-left text-[13px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-white cursor-pointer",
                itemLayout,
              )}
            >
              <Music2 className="size-[18px] shrink-0" />
              {!collapsed && <span className="truncate">Open audio files</span>}
            </button>
          </SidebarTooltip>
        </div>

        <SidebarTooltip collapsed={collapsed} label="Settings">
          <button
            type="button"
            aria-label="Settings"
            aria-current={activeView === "settings" ? "page" : undefined}
            onClick={() => onSelectView("settings")}
            className={cn(
              "relative mt-auto flex shrink-0 items-center text-left text-[13.5px] transition-colors cursor-pointer",
              itemLayout,
              activeView === "settings"
                ? "font-semibold text-[var(--text-primary)]"
                : "text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-white",
            )}
          >
            {activeView === "settings" && (
              <motion.div
                layoutId="active-nav-pill"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="pointer-events-none absolute inset-0 rounded-xl bg-[var(--active-surface)]"
              />
            )}
            <Settings className="relative z-10 size-[18px] shrink-0" />
            {!collapsed && <span className="relative z-10 truncate">Settings</span>}
          </button>
        </SidebarTooltip>
      </nav>
    </aside>
  );
}
