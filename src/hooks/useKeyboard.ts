import { useEffect } from "react";
import { hasMod } from "../lib/platform";
import { useAppStore } from "../store/useAppStore";

function inTextField(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || el.isContentEditable;
}

/** Central in-app keyboard layer (spec 08). */
export function useKeyboard() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const store = useAppStore.getState();
      const typing = inTextField(e.target);

      // Esc always works (cancel mode / deselect), even from inputs.
      if (e.key === "Escape") {
        if (store.mode === "drawing") store.stopDrawing();
        else if (store.selectedBoxIndex != null) store.deselect();
        return;
      }
      if (typing) return;

      const hasImage = store.currentImage != null;
      const mod = hasMod(e);

      // Image navigation (Space / Shift+Space) and delete-image (mod+Delete) are
      // owned by the native Image menu's accelerators (spec 08) — not handled here.

      // Zoom controls.
      if (mod && (e.key === "=" || e.key === "+")) {
        e.preventDefault();
        store.zoomIn();
        return;
      }
      if (mod && e.key === "-") {
        e.preventDefault();
        store.zoomOut();
        return;
      }
      if (mod && e.key === "0") {
        e.preventDefault();
        store.fit();
        return;
      }
      if (mod) return; // leave other mod combos to the OS / native menu

      // WASD nudge step: 4px with Shift held, otherwise 1px.
      const step = e.shiftKey ? 4 : 1;

      switch (e.key) {
        case "f":
        case "F":
          if (hasImage) store.startDrawing();
          break;
        case "x":
        case "X":
        case "Delete":
        case "Backspace":
          e.preventDefault();
          if (store.selectedBoxIndex != null) store.deleteSelectedBox();
          break;
        // Image navigation (also available via native Image menu: Space / Shift+Space).
        case "q":
        case "Q":
          e.preventDefault();
          store.prevImage();
          break;
        case "e":
        case "E":
          e.preventDefault();
          store.nextImage();
          break;
        // Nudge the selected box (WASD): 1px, or 4px with Shift. No-op when nothing is selected.
        case "w":
        case "W":
          if (hasImage) {
            e.preventDefault();
            store.nudgeSelectedBox(0, -step);
          }
          break;
        case "s":
        case "S":
          if (hasImage) {
            e.preventDefault();
            store.nudgeSelectedBox(0, step);
          }
          break;
        case "a":
        case "A":
          if (hasImage) {
            e.preventDefault();
            store.nudgeSelectedBox(-step, 0);
          }
          break;
        case "d":
        case "D":
          if (hasImage) {
            e.preventDefault();
            store.nudgeSelectedBox(step, 0);
          }
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
