# 07 — Zoom & Pan

## Purpose
Let the user zoom into the image for precise annotation and navigate around it when the zoomed
image overflows the canvas viewport.

## Dependencies
- [03-app-shell-and-state.md](./03-app-shell-and-state.md) (`zoom`, `pan`, mode).
- [06-annotation-canvas.md](./06-annotation-canvas.md) (consumes the transform).

## Transform model
- Maintain a transform mapping **image space ↔ screen space** from `zoom` and `pan`.
- **Fit baseline:** at "Fit", the image is scaled so it fully fits the canvas viewport
  (contain), centered; treat this as the reset state. Define `zoom` relative to the viewport so
  Fit recomputes correctly when the window/panel resizes.
- Zoom steps are multiplicative (e.g. ×1.2 per step) with sensible min/max bounds.
- Provide helpers `screenToImage(pt)` and `imageToScreen(pt)` used by the canvas for drawing
  and hit-testing. Stored box coordinates are always in image space and never change with zoom.

## Zoom controls
- **Zoom in:** `mod+=` , and `mod + Mouse Wheel Up`. Header **Zoom In** button.
- **Zoom out:** `mod+-` , and `mod + Mouse Wheel Down`. Header **Zoom Out** button.
- **Fit / reset:** `mod+0`. Header **Fit** button. Resets zoom to fit and recenters.
- `mod` = `Cmd` on macOS, `Ctrl` on Windows.
- Mouse-wheel zoom should zoom toward the cursor position (keep the point under the cursor
  stable) when feasible; otherwise zoom toward the viewport center.
- `mod + wheel` must `preventDefault` to avoid the browser/webview page zoom.

## Pan & scroll (when zoomed image overflows the viewport)
- **Drag to pan:** in `mode === 'idle'`, pressing on empty canvas (not on a box/handle) and
  dragging pans the image. Panning is **disabled** in `mode === 'drawing'` (drag draws a box
  there). Use a grab/grabbing cursor while panning.
- **Wheel scroll (no modifier):**
  - Wheel up/down → scroll the view **up/down** (vertical pan).
  - `Shift + Wheel up` → scroll **left**; `Shift + Wheel down` → scroll **right** (horizontal
    pan).
- Clamp pan so the image cannot be dragged completely out of view (keep it within reasonable
  bounds; when the image is smaller than the viewport on an axis, keep it centered on that
  axis).

## Behavior notes
- Switching images resets to Fit (see [03](./03-app-shell-and-state.md) `selectImage`).
- Window/panel resize: **the Fit baseline is recomputed from the live viewport size and the
  user's `zoom` multiplier is preserved** (effective scale = fitScale × zoom). So `zoom === 1`
  always re-fits to the new viewport, and a zoomed-in view keeps its relative magnification.
  Pan is re-clamped to the new bounds on every viewport change.

## Acceptance criteria
- All three zoom controls work via both hotkey and button; `mod+0` returns to a correct fit.
- `mod+wheel` zooms (not page-zoom); plain wheel scrolls vertically; `shift+wheel` horizontally.
- Drag-pan works only in idle mode and is clamped; drawing-mode drag does not pan.
- Drawing/selecting while zoomed lands on the correct image pixels (transform is accurate).
