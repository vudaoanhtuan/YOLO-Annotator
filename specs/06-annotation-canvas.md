# 06 — Annotation Canvas

## Purpose
The main editing area: render the current image with its person bounding boxes, and let the
user draw, select, move, resize, delete, and clear boxes via mouse + keyboard.

## Dependencies
- [03-app-shell-and-state.md](./03-app-shell-and-state.md) (store: boxes, selection, mode).
- [07-zoom-and-pan.md](./07-zoom-and-pan.md) (coordinate transforms; this spec assumes a
  `screen ↔ image` mapping exists — at minimum, identity at fit zoom).
- [02-data-model-and-db.md](./02-data-model-and-db.md) (box shape, persistence via [09](./09-save-autosave-and-delete.md)).

## Coordinate system
- Boxes are stored in **original image pixel space** as integers `(xMin, yMin, xMax, yMax)`.
- The canvas maintains a transform between **image space** and **screen space** based on zoom +
  pan ([07](./07-zoom-and-pan.md)). All hit-testing and drawing happen by converting through
  this transform; stored coordinates never depend on zoom.
- On commit (draw/move/resize end): round to integers, clamp to `[0,width] × [0,height]`, and
  enforce a **minimum box size** of `MIN_BOX = 4` px in image space — boxes smaller than this in
  either dimension are discarded (on create) or rejected (on resize, snap back).

## Header bar
Top of the main area. Contains:
- **Info:** current image file name; current box count (`boxes.length`).
- **Buttons** (each with the corresponding hotkey as tooltip):
  - **Add** — `startDrawing()` (hotkey `f`).
  - **Delete** — `deleteSelectedBox()` (hotkeys `x` / `Delete` / `Backspace`); disabled when
    nothing selected.
  - **Clear** — remove all boxes; **must show a confirm dialog** first. On confirm:
    `clearBoxes()`.
  - **Zoom In / Zoom Out / Fit** — see [07](./07-zoom-and-pan.md).

## Rendering
- Draw the image scaled/positioned by the current transform.
- Draw each box as a rectangle outline (light-theme stroke, e.g. accent blue); the **selected**
  box is visually distinct (thicker/different color) and shows **resize handles** at its 4
  corners and 4 edge midpoints.
- Implementation may use an HTML `<img>` + absolutely-positioned `<div>` overlays, or a
  `<canvas>`. Either is fine; overlays make handle hit-testing simpler. Keep it abstracted so
  zoom/pan only changes the transform.

## Drawing mode (`mode === 'drawing'`)
Entered via Add button or `f`.
- Cursor becomes a **crosshair** over the canvas.
- Press left mouse button at the first corner → drag → release at the opposite corner to create
  a box. The rectangle previews live while dragging (normalize so min<max regardless of drag
  direction).
- On release: convert to image space, round, clamp, enforce `MIN_BOX`. If valid, `addBox()` and
  select the new box; if too small, discard. Then **exit** drawing mode (single-box-per-Add;
  press `f`/Add again for the next). 
- `Esc` while drawing: cancel any in-progress rectangle (after press, before release) **and**
  exit drawing mode.
- While in drawing mode, image dragging/panning is disabled (see [07](./07-zoom-and-pan.md)).

## Selection & editing (`mode === 'idle'`)
### Selecting
- Click selects a box. **Overlap resolution:**
  - If the click point is **inside** one or more boxes, select the **topmost** box (last in
    draw order / highest index — define a consistent z-order; newest on top).
  - If the click is **near an edge** (within `EDGE_HIT = 6` px screen-space) of one or more
    boxes, select the box whose edge is **nearest** to the cursor. Edge proximity takes
    precedence over inside-containment when both apply, so users can grab an edge of a box
    that sits behind another.
- `Esc` deselects.
- Clicking empty space deselects.

### Moving
- Press inside the selected box (or any box — the pressed box becomes selected) and drag to
  translate it. The box follows the cursor; on release, clamp so the whole box stays within
  image bounds, round to integers, `updateBox()`.

### Resizing
- Press a corner/edge handle of the selected box and drag to resize:
  - Corner handles resize in both axes; edge handles resize one axis.
  - Normalize so min<max (allow dragging a handle past the opposite side — it flips).
  - On release: clamp to image bounds, enforce `MIN_BOX` (snap back if violated), round,
    `updateBox()`.

### Cursors (hover, idle mode)
Change the cursor to communicate the action under the pointer:
- Over a box body (selected) → `move`.
- Over corner handles → diagonal resize (`nwse-resize` / `nesw-resize` as appropriate).
- Over edge handles → axis resize (`ns-resize` / `ew-resize`).
- Otherwise → `default`.

## Deleting & clearing
- **Delete selected** (`x` / `Delete` / `Backspace` or button): remove the selected box,
  clear selection. No-op if nothing selected.
- **Clear**: confirm dialog → remove all boxes, clear selection.

## Dirtiness
- Any create/move/resize/delete/clear sets `dirty=true`, `saveStatus='unsaved'`. Persistence
  is handled by [09](./09-save-autosave-and-delete.md) (autosave / on image change / on close).

## Edge cases
- Hotkeys for box delete (`x`/Delete/Backspace) and drawing (`f`) must not fire while a text
  input/dialog is focused.
- When no image is loaded, the canvas shows an empty/placeholder state and ignores edit input.
- Boxes drawn while zoomed/panned must land at the correct image pixels (verify the transform).

## Acceptance criteria
- Full lifecycle works at any zoom: draw → select → move → resize → delete → clear.
- Overlap rules behave: topmost on inside-click; nearest-edge on edge-click.
- `Esc` cancels an in-progress draw and exits drawing mode; `Esc` deselects in idle mode.
- Cursor reflects the hovered handle/body; minimum-size and clamping enforced.
- Box count in the header and the canvas stay in sync with the store.
