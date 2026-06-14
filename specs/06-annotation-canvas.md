# 06 — Annotation Canvas

## Purpose
The main editing area: render the current image with its object bounding boxes, and let the
user draw, select, move, resize, delete, and clear boxes via mouse + keyboard. Each box carries
a class (see [Classes & colors](#classes--colors)).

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
- Draw each box as a rectangle outline in its **class color** (see below); the **selected** box
  is visually distinct: thicker **dashed** edges plus a very light fill in the same color. No
  handle squares are drawn — every box's edges and corners are directly grabbable along their
  full length (see Resizing).
- Implementation may use an HTML `<img>` + absolutely-positioned `<div>` overlays, or a
  `<canvas>`. Either is fine; overlays make hit-testing simpler. Keep it abstracted so
  zoom/pan only changes the transform.

## Classes & colors
- Class names come from the dataset's `classes.txt` (store `classNames`; see
  [02](./02-data-model-and-db.md)). When `classNames.length <= 1` the dataset is single-class.
- Each class is drawn in a distinct color from a fixed palette of **7 colors**
  (`src/lib/palette.ts`), rotating by class index: `color = palette[classId % 7]`.
- **Class label:** when `classNames.length > 1`, render the class name at each box's **top-left
  corner** (background = class color). When single-class, no label is shown.
- **Choosing a class on draw:** after a valid box is drawn,
  - single-class → assign class 0 immediately (no dialog);
  - multi-class → open a modal **class picker** with **Ok** / **Cancel**. Ok adds the box with
    the chosen class; Cancel discards the new box. Number keys `1`–`9` select, `Enter` = Ok,
    `Esc` = Cancel. The last-chosen class is pre-selected next time.
- **Reassigning a class:** double-clicking a box (multi-class only) reopens the picker to change
  that box's class; Cancel leaves it unchanged.

## Drawing mode (`mode === 'drawing'`)
Entered via Add button or `f`.
- Cursor becomes a **crosshair** over the canvas.
- Press left mouse button at the first corner → drag → release at the opposite corner to create
  a box. The rectangle previews live while dragging (normalize so min<max regardless of drag
  direction).
- On release: convert to image space, round, clamp, enforce `MIN_BOX`. If valid, request a class
  for the new box (single-class → `addBox()` with class 0; multi-class → class picker, then
  `addBox()` on Ok / discard on Cancel) and select it; if too small, discard. Then **exit**
  drawing mode (single-box-per-Add; press `f`/Add again for the next). 
- `Esc` while drawing: cancel any in-progress rectangle (after press, before release) **and**
  exit drawing mode.
- While in drawing mode, image dragging/panning is disabled (see [07](./07-zoom-and-pan.md)).

## Selection & editing (`mode === 'idle'`)
Selection does not require a separate click — pressing the mouse on a box both selects it and
begins the gesture (resize on an edge/corner, move inside the body), all in one action.
### Selecting
- Pressing an **edge or corner** of a box selects it and starts a **resize** (see Resizing).
- Pressing **inside** a box body selects it and starts a **move** (see Moving).
- **Overlap resolution:**
  - Edge/corner proximity (within `EDGE_HIT = 6` px screen-space for edges, `CORNER_HIT = 10` px
    for corners) takes precedence over inside-containment, so users can grab an edge of a box
    that sits behind another. When more than one box's edge qualifies, the box whose edge is
    **nearest** to the cursor wins; corners take precedence over edges.
  - Otherwise (press inside, away from any edge) select the **topmost** containing box (last in
    draw order / highest index — newest on top).
- `Esc` deselects.
- Clicking empty space deselects.

### Moving
- Press inside a box body (the pressed box becomes selected) and drag to translate it. The box
  follows the cursor; on release, clamp so the whole box stays within image bounds, round to
  integers, `updateBox()`.
- **Nudging:** with a box selected, `w` / `a` / `s` / `d` move it up / left / down / right by
  **1px** in image space; holding **Shift** (`Shift+WASD`) moves by **4px**. Movement is clamped
  to image bounds; each press marks the image dirty. Keys auto-repeat while held
  (`nudgeSelectedBox(dx, dy)`).

### Resizing
- Hover over **any** box's edge or corner — anywhere along the edge, not just a midpoint. Press
  the left mouse button to select+highlight that box and begin resizing in the same gesture,
  then drag and release to commit. No prior selection is required.
  - Corners resize in both axes; edges resize one axis.
  - Normalize so min<max (allow dragging an edge past the opposite side — it flips).
  - On release: clamp to image bounds, enforce `MIN_BOX` (snap back if violated), round,
    `updateBox()`.

### Cursors (hover, idle mode)
Change the cursor to communicate the action under the pointer, for **any** box (not just the
selected one):
- Over a box's corner → diagonal resize (`nwse-resize` / `nesw-resize` as appropriate).
- Over a box's edge → axis resize (`ns-resize` / `ew-resize`).
- Over a box body (away from edges) → `move`.
- Otherwise → `default`.

## Deleting & clearing
- **Delete selected** (`x` / `Delete` / `Backspace` or button): remove the selected box,
  clear selection. No-op if nothing selected.
- **Clear**: confirm dialog → remove all boxes, clear selection.

## Dirtiness
- Any create/move/resize/delete/clear sets `dirty=true`, `saveStatus='unsaved'`. Persistence
  is handled by [09](./09-save-autosave-and-delete.md) (autosave / on image change / on close).

## Edge cases
- Hotkeys for box delete (`x`/Delete/Backspace), drawing (`f`), and nudging (`w`/`a`/`s`/`d`,
  including `Shift+WASD`) must not fire while a text input/dialog is focused. Nudge keys are a
  no-op when no box is selected.
- When no image is loaded, the canvas shows an empty/placeholder state and ignores edit input.
- Boxes drawn while zoomed/panned must land at the correct image pixels (verify the transform).

## Acceptance criteria
- Full lifecycle works at any zoom: draw → select → move → resize → delete → clear.
- Overlap rules behave: topmost on inside-click; nearest-edge on edge-click.
- `Esc` cancels an in-progress draw and exits drawing mode; `Esc` deselects in idle mode.
- Cursor reflects the hovered handle/body; minimum-size and clamping enforced.
- Box count in the header and the canvas stay in sync with the store.
