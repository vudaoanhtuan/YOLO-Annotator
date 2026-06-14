import { useEffect, useState } from "react";
import { colorForClass } from "../lib/palette";
import { getLastClassId, useAppStore } from "../store/useAppStore";

/**
 * Class picker shown after drawing a box (or on double-click to reassign), when the
 * dataset has more than one class. Ok assigns the selected class; Cancel discards a
 * new box / leaves an existing one unchanged.
 */
export function ClassDialog() {
  const classDialog = useAppStore((s) => s.classDialog);
  const classNames = useAppStore((s) => s.classNames);
  const boxes = useAppStore((s) => s.boxes);
  const confirmClass = useAppStore((s) => s.confirmClass);
  const cancelClass = useAppStore((s) => s.cancelClass);

  // Default selection: the box's current class when editing, else the last-used class.
  const initial =
    classDialog?.mode === "edit"
      ? boxes[classDialog.index]?.classId ?? 0
      : getLastClassId();
  const [selected, setSelected] = useState(initial);

  // Reset the selection each time the dialog opens.
  useEffect(() => {
    if (classDialog) setSelected(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classDialog]);

  // Keyboard: number keys select, Enter confirms, Esc cancels.
  useEffect(() => {
    if (!classDialog) return;
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        cancelClass();
      } else if (e.key === "Enter") {
        e.preventDefault();
        confirmClass(selected);
      } else if (/^[1-9]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx < classNames.length) {
          e.preventDefault();
          setSelected(idx);
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [classDialog, selected, classNames.length, confirmClass, cancelClass]);

  if (!classDialog) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onMouseDown={cancelClass}>
      <div
        className="w-72 rounded-xl border border-line bg-surface p-4 shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-3 text-sm font-medium text-ink">Choose class</div>
        <div className="max-h-64 space-y-1 overflow-auto">
          {classNames.map((name, i) => (
            <button
              key={i}
              onClick={() => setSelected(i)}
              onDoubleClick={() => confirmClass(i)}
              className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-sm transition-colors ${
                i === selected ? "border-accent bg-accent/10 text-ink" : "border-line text-ink hover:bg-line/40"
              }`}
            >
              <span className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: colorForClass(i) }} />
              <span className="shrink-0 text-xs text-muted">{i + 1}</span>
              <span className="truncate">{name}</span>
            </button>
          ))}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button
            onClick={cancelClass}
            className="rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:bg-line/40"
          >
            Cancel
          </button>
          <button
            onClick={() => confirmClass(selected)}
            className="rounded-lg border border-accent bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent/90"
          >
            Ok
          </button>
        </div>
      </div>
    </div>
  );
}
