import { useAppStore } from "../store/useAppStore";
import { modLabel } from "../lib/platform";

function Btn({
  onClick,
  disabled,
  title,
  children,
  active,
}: {
  onClick: () => void;
  disabled?: boolean;
  title: string;
  children: React.ReactNode;
  active?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex min-w-[2rem] items-center justify-center rounded-lg border px-3 py-1.5 text-sm font-medium shadow-sm outline-none transition-all duration-150 focus-visible:ring-2 focus-visible:ring-accent/40 active:scale-95 disabled:pointer-events-none disabled:opacity-40 disabled:shadow-none ${
        active
          ? "border-accent bg-accent text-white shadow-accent/25 hover:bg-accent/90"
          : "border-line bg-surface text-ink hover:border-line hover:bg-line/40 hover:shadow"
      }`}
    >
      {children}
    </button>
  );
}

export function Header() {
  const currentImage = useAppStore((s) => s.currentImage);
  const boxCount = useAppStore((s) => s.boxes.length);
  const mode = useAppStore((s) => s.mode);
  const selectedBoxIndex = useAppStore((s) => s.selectedBoxIndex);

  const startDrawing = useAppStore((s) => s.startDrawing);
  const deleteSelectedBox = useAppStore((s) => s.deleteSelectedBox);
  const clearBoxes = useAppStore((s) => s.clearBoxes);
  const zoomIn = useAppStore((s) => s.zoomIn);
  const zoomOut = useAppStore((s) => s.zoomOut);
  const fit = useAppStore((s) => s.fit);

  const hasImage = currentImage != null;

  const onClear = () => {
    if (boxCount === 0) return;
    if (window.confirm(`Remove all ${boxCount} box(es) from this image?`)) clearBoxes();
  };

  return (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line bg-surface px-3">
      {/* Info — image navigation lives in the native Image menu (spec 08). */}
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate text-sm font-medium text-ink" title={currentImage ?? undefined}>
          {currentImage ?? "No image"}
        </span>
        <span className="shrink-0 text-sm text-muted">
          {boxCount} box{boxCount === 1 ? "" : "es"}
        </span>
      </div>

      {/* Editing buttons */}
      <div className="ml-auto flex items-center gap-2">
        <Btn onClick={startDrawing} disabled={!hasImage} active={mode === "drawing"} title="Add box (f)">
          Add
        </Btn>
        <Btn
          onClick={deleteSelectedBox}
          disabled={selectedBoxIndex == null}
          title="Delete selected box (x / Delete)"
        >
          Delete
        </Btn>
        <Btn onClick={onClear} disabled={boxCount === 0} title="Clear all boxes">
          Clear
        </Btn>
        <div className="mx-1 h-5 w-px bg-line" />
        <Btn onClick={zoomOut} disabled={!hasImage} title={`Zoom out (${modLabel}-)`}>
          −
        </Btn>
        <Btn onClick={fit} disabled={!hasImage} title={`Fit (${modLabel}0)`}>
          Fit
        </Btn>
        <Btn onClick={zoomIn} disabled={!hasImage} title={`Zoom in (${modLabel}=)`}>
          +
        </Btn>
      </div>
    </div>
  );
}
