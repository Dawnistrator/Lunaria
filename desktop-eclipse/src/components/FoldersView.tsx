import { Folder, FolderPlus, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/utils";
import type { FolderSummary } from "@/types/eclipse";

interface FoldersViewProps {
  watchedFolders: string[];
  folderSummaries: FolderSummary[];
  scanning: boolean;
  onAddFolder: () => void;
  onRescan: () => void;
  onRemoveFolder: (folderPath: string) => void;
}

export function FoldersView({
  watchedFolders,
  folderSummaries,
  scanning,
  onAddFolder,
  onRescan,
  onRemoveFolder,
}: FoldersViewProps) {
  return (
    <div className="space-y-5 pt-5 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.03em] text-[var(--text-primary)]">
            Watched Music Folders
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">
            Rayon parallel scanner indexes FLAC, WAV, ALAC, M4A, AAC, MP3, OGG, AIFF, and CUE sheets offline.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="default" onClick={onAddFolder}>
            <FolderPlus className="h-3.5 w-3.5" />
            Add Folder
          </Button>
          <Button variant="glass" onClick={onRescan} disabled={scanning}>
            <RefreshCw className={`h-3.5 w-3.5 ${scanning ? "animate-spin" : ""}`} />
            Rescan All
          </Button>
        </div>
      </div>

      {watchedFolders.length === 0 ? (
        <div className="glass-card rounded-xl p-8 text-center">
          <Folder className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-medium text-slate-100">No folders watched</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Click &quot;Add Folder&quot; or drag folders directly onto Lunaria Eclipse.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {watchedFolders.map((folder) => {
            const norm = folder.replace(/\\/g, "/").toLowerCase();
            const matched = folderSummaries.filter((s) =>
              s.path.replace(/\\/g, "/").toLowerCase().startsWith(norm),
            );
            const totalTracks = matched.reduce((acc, item) => acc + item.track_count, 0);
            const totalMs = matched.reduce((acc, item) => acc + item.total_duration_ms, 0);
            return (
              <div
                key={folder}
                className="glass-card flex items-center justify-between gap-4 rounded-xl px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-white/[0.04] text-[var(--accent)]">
                    <Folder className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium text-slate-100">
                      {folder}
                    </div>
                    <div className="mono-tabular text-[11px] text-[var(--text-muted)]">
                      {totalTracks} {totalTracks === 1 ? "track" : "tracks"} ·{" "}
                      {formatDuration(totalMs)}
                    </div>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onRemoveFolder(folder)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-rose-300" />
                  Remove
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
