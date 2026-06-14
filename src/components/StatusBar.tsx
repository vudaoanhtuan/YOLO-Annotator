import { useAppStore } from "../store/useAppStore";

const SAVE_TEXT: Record<string, { label: string; cls: string }> = {
  saved: { label: "Saved", cls: "text-viewed font-medium" },
  unsaved: { label: "Unsaved changes", cls: "text-attention font-medium" },
  saving: { label: "Saving…", cls: "text-muted" },
};

export function StatusBar() {
  const datasetName = useAppStore((s) => s.datasetName);
  const datasetDir = useAppStore((s) => s.datasetDir);
  const imageFiles = useAppStore((s) => s.imageFiles);
  const classNames = useAppStore((s) => s.classNames);
  const currentImage = useAppStore((s) => s.currentImage);
  const viewed = useAppStore((s) => s.viewed);
  const saveStatus = useAppStore((s) => s.saveStatus);

  const total = imageFiles.length;
  const viewedCount = viewed.size;
  const unviewedCount = total - viewedCount;
  const currentIndex = currentImage ? imageFiles.indexOf(currentImage) : -1;

  if (!datasetName) {
    return null;
  }

  const save = SAVE_TEXT[saveStatus] ?? SAVE_TEXT.saved;

  return (
    <div className="flex h-7 shrink-0 items-center gap-4 overflow-hidden border-t border-line bg-surface px-3 text-sm text-muted">
      <span className="truncate" title={datasetDir ?? datasetName}>
        <span className="text-muted">Dataset:</span>{" "}
        <span className="font-medium text-ink">{datasetDir ?? datasetName}</span>
      </span>
      <span>
        <span className="text-muted">Image:</span>{" "}
        <span className="text-ink">{currentIndex >= 0 ? currentIndex + 1 : "—"}</span>
        <span className="text-muted"> / {total}</span>
      </span>
      <span className="flex items-center gap-1">
        <span className="h-2 w-2 rounded-full bg-viewed" />
        Viewed <span className="text-ink">{viewedCount}</span>
      </span>
      <span className="flex items-center gap-1">
        <span className="h-2 w-2 rounded-full bg-unviewed" />
        Unviewed <span className="text-ink">{unviewedCount}</span>
      </span>
      {classNames.length > 1 && (
        <span>
          <span className="text-muted">Classes:</span>{" "}
          <span className="text-ink">{classNames.length}</span>
        </span>
      )}
      <span className={`ml-auto ${save.cls}`}>{save.label}</span>
    </div>
  );
}
