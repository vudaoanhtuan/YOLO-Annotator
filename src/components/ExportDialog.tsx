import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import type { ExportProgress } from "../lib/types";
import { useAppStore } from "../store/useAppStore";

/**
 * Export-to-YOLO dialog (spec 10). A state machine: pick an output dir → blocking progress →
 * done/error. The overlay blocks interaction; while exporting there is no way to close it.
 */
export function ExportDialog() {
  const exportState = useAppStore((s) => s.exportState);
  const setExportDir = useAppStore((s) => s.setExportDir);
  const setExportProgress = useAppStore((s) => s.setExportProgress);
  const runExport = useAppStore((s) => s.runExport);
  const closeExportDialog = useAppStore((s) => s.closeExportDialog);

  // Track backend progress events while a dataset is exporting.
  useEffect(() => {
    const unlisten = listen<ExportProgress>("export_progress", (event) => {
      setExportProgress(event.payload.done, event.payload.total);
    });
    return () => {
      void unlisten.then((f) => f());
    };
  }, [setExportProgress]);

  // Esc closes the dialog, except while exporting.
  useEffect(() => {
    if (!exportState || exportState.phase === "exporting") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeExportDialog();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [exportState, closeExportDialog]);

  if (!exportState) return null;

  const browse = async () => {
    if (exportState.phase !== "configuring") return;
    const dir = await open({
      directory: true,
      multiple: false,
      defaultPath: exportState.outputDir,
      title: "Export to YOLO",
    });
    if (typeof dir === "string") setExportDir(dir);
  };

  // Clicking the backdrop cancels — but never while exporting.
  const onBackdrop = exportState.phase === "exporting" ? undefined : closeExportDialog;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onMouseDown={onBackdrop}>
      <div
        className="w-96 rounded-xl border border-line bg-surface p-4 shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-3 text-sm font-medium text-ink">Export to YOLO</div>

        {exportState.phase === "configuring" && (
          <>
            <div className="mb-1 text-xs text-muted">Output directory</div>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1 truncate rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-sm text-ink">
                {exportState.outputDir}
              </div>
              <button
                onClick={browse}
                className="shrink-0 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:bg-line/40"
              >
                Browse…
              </button>
            </div>
            <p className="mt-2 text-xs text-muted">
              Existing label files in this folder will be overwritten.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={closeExportDialog}
                className="rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:bg-line/40"
              >
                Cancel
              </button>
              <button
                onClick={() => void runExport()}
                className="rounded-lg border border-accent bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent/90"
              >
                Export
              </button>
            </div>
          </>
        )}

        {exportState.phase === "exporting" && (
          <div className="flex items-center gap-3 py-2 text-sm text-ink">
            <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line border-t-accent" />
            <span>
              {exportState.total > 0
                ? `Exporting ${exportState.done}/${exportState.total}…`
                : "Exporting…"}
            </span>
          </div>
        )}

        {exportState.phase === "done" && (
          <>
            <p className="py-2 text-sm text-ink">
              Exported {exportState.summary.fileCount} label file
              {exportState.summary.fileCount === 1 ? "" : "s"} ({exportState.summary.boxCount} box
              {exportState.summary.boxCount === 1 ? "" : "es"}).
            </p>
            <div className="mt-4 flex justify-end">
              <button
                onClick={closeExportDialog}
                className="rounded-lg border border-accent bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent/90"
              >
                Ok
              </button>
            </div>
          </>
        )}

        {exportState.phase === "error" && (
          <>
            <p className="py-2 text-sm text-attention">{exportState.message}</p>
            <div className="mt-4 flex justify-end">
              <button
                onClick={closeExportDialog}
                className="rounded-lg border border-accent bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent/90"
              >
                Ok
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
