# 10 — Export to YOLO

## Purpose
Export the dataset's annotations from `labels.sqlite` to the standard on-disk **YOLO** format:
one `<image-stem>.txt` per image, each line `class_id center_x center_y width height` with
coordinates **normalized to [0,1]**. Exposed via a native **Export** menu and driven by a modal
dialog (pick output dir → blocking progress → done/error).

## Dependencies
- [02-data-model-and-db.md](./02-data-model-and-db.md) (`images`/`objects` tables, image sizes).
- [03-app-shell-and-state.md](./03-app-shell-and-state.md) (store, dataset dir, `saveCurrent`).
- [08-menus-and-shortcuts.md](./08-menus-and-shortcuts.md) (native menu → store action routing).

## Export menu — native Tauri menu
A third native submenu, **Export**, built in Rust alongside File and Image.

| Item | Accelerator | Action |
|------|-------------|--------|
| Export to YOLO | — | Open the export dialog (`openExportDialog()`). |

The menu click emits a native `menu` event (`export_yolo`) the frontend routes to the store, as
with the File/Image menus.

## Output format
Boxes are stored as pixel ints (`x_min,y_min,x_max,y_max`) in original image space. For an image
`W`×`H` (read from the `images` row), each box becomes:
```
cx = (x_min + x_max) / 2 / W
cy = (y_min + y_max) / 2 / H
w  = (x_max - x_min) / W
h  = (y_max - y_min) / H
line = "{class_id} {cx:.6} {cy:.6} {w:.6} {h:.6}"
```
- A `.txt` is written for **every** `.jpg`/`.jpeg` in `images/`.
- Images with no boxes — including never-opened images that have **no DB record** — get an
  **empty** `.txt` (standard YOLO negative-sample convention). Empty files need no dimensions, so
  no image-decoding is required.
- Degenerate boxes (zero area, or a zero-size image) are skipped.

## Output location & overwrite
- Default output dir = `<datasetDir>/labels`. The dialog lets the user browse to another dir.
- The dir is created if missing (`create_dir_all`). Label files are **always overwritten**.

## Backend command
`export_yolo(output_dir) -> ExportSummary { fileCount, boxCount }` (spec 02 command set).
- Declared `#[tauri::command(async)]` so the (potentially slow) file I/O runs **off the main
  thread** and never freezes the webview.
- Enumerates `images/` (same image filter as `open_dataset`, sorted), writes one `.txt` per file,
  and after each file emits an `export_progress` event `{ done, total }`.

## Dialog state machine (frontend)
Store: `exportState: ExportState | null`.
```ts
type ExportState =
  | { phase: "configuring"; outputDir: string }
  | { phase: "exporting"; done: number; total: number }
  | { phase: "done"; summary: ExportSummary }
  | { phase: "error"; message: string };
```
- `openExportDialog()`: no-op if no dataset open; otherwise `saveCurrent()` first (flush dirty
  edits so the latest boxes export), then enter `configuring` with the default `labels/` dir.
- **configuring**: show output dir + Browse… (native folder picker), Cancel and Export buttons.
- **exporting**: blocking overlay, "Exporting {done}/{total}…", no buttons; cannot be dismissed
  (no backdrop/Esc close). Updated from `export_progress` events.
- **done**: "Exported N label files (M boxes)" + Ok.
- **error**: error message + Ok.

## Acceptance criteria
- An **Export** menu with **Export to YOLO** appears in the native menu bar.
- Choosing it opens the dialog defaulting to `<dataset>/labels`; Browse changes the target.
- Export writes one `.txt` per image in `images/`; annotated images contain normalized lines in
  `[0,1]`; un-annotated images get an empty `.txt`. Re-exporting overwrites existing files.
- During a large export the window stays responsive and the progress count advances.
- The dialog cannot be dismissed while exporting; on completion Ok closes it.
