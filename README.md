# YOLO Annotator

An offline desktop app for drawing **object bounding boxes** over images, producing labels for
training a YOLO object-detection model. It supports **multiple classes** (configured via an
optional `classes.txt`) and falls back to a single unknown class when none is configured. Output
is a per-dataset SQLite file that downstream tooling consumes.

Built with [Tauri 2](https://tauri.app/) (Rust backend + webview frontend), React + TypeScript,
[Zustand](https://github.com/pmndrs/zustand) for state, and Tailwind CSS. Targets **macOS** and
**Windows**.

## Getting started

Requirements: a [Rust toolchain](https://rustup.rs/), Node.js, and [pnpm](https://pnpm.io/).

```bash
pnpm install      # install JS dependencies
pnpm dev          # run the app in development (tauri dev)
pnpm build        # produce a release bundle (tauri build)
pnpm typecheck    # tsc --noEmit
```

Open a dataset from the **File → Open dataset** menu (`Cmd/Ctrl+O`) and point it at a dataset
directory (see below).

## Dataset structure

A dataset is a directory containing an `images/` folder and an optional `classes.txt`. The tool
creates `labels.sqlite` and a `trash/` folder as needed:

```
<dataset_name>/
├── images/
│   ├── img_001.jpeg
│   ├── img_002.jpeg
│   └── ...
├── classes.txt       # optional; class names, one per line, 0-indexed
├── trash/            # created on first image deletion; holds deleted image files
└── labels.sqlite     # created by this tool on first open
```

- Images are `.jpeg` / `.jpg` files (case-insensitive), listed sorted by file name.
- Opening a dataset is fast: `labels.sqlite` is created if missing and image files are scanned,
  but a row is only inserted into the `images` table the first time you select that image.
- **Deleting** an image moves the file to `trash/` and removes its DB rows — it is not destroyed.

### Classes

`classes.txt` lists class names, one per line, indexed from 0 (first line = class 0). It is
**optional**:

- **No / empty `classes.txt`:** there is a single unknown class. Every box is class 0, drawn in
  one color, with no class label and no class picker.
- **Two or more classes:** each box shows its class name at its top-left corner, and after you
  draw a box a dialog asks which class to assign (**Ok** to keep, **Cancel** to discard the
  box). Double-click an existing box to reassign its class.

Each class is drawn in a distinct color from a fixed palette of **7 colors**; classes beyond the
7th reuse colors (color = palette[class index mod 7]).

### `labels.sqlite` schema

Two tables. Box coordinates are integers in **original image pixel space** (independent of zoom),
with `0 ≤ x_min < x_max ≤ width` and `0 ≤ y_min < y_max ≤ height`.

```sql
CREATE TABLE images (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  file_name TEXT    NOT NULL UNIQUE,   -- base name incl. extension, e.g. "img_001.jpeg"
  width     INTEGER NOT NULL,
  height    INTEGER NOT NULL
);

CREATE TABLE objects (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  image_id INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  class_id INTEGER NOT NULL DEFAULT 0,   -- 0-indexed class; matches classes.txt line
  x_min    INTEGER NOT NULL,
  y_min    INTEGER NOT NULL,
  x_max    INTEGER NOT NULL,
  y_max    INTEGER NOT NULL
);

CREATE INDEX idx_objects_image_id ON objects(image_id);
```

Each row in `objects` is one bounding box `(class_id, x_min, y_min, x_max, y_max)` linked to an
image. Deleting an image cascades to its boxes (`PRAGMA foreign_keys = ON`).

## Hotkeys

`mod` = `Cmd` on macOS, `Ctrl` on Windows.

### Dataset & navigation

| Action | Hotkey |
|--------|--------|
| Open dataset | `mod+O` |
| Save current image | `mod+S` |
| Next image | `Space` · `e` |
| Previous image | `Shift+Space` · `q` |
| Delete current image (→ `trash/`) | `mod+Backspace` |

### Bounding boxes

| Action | Hotkey |
|--------|--------|
| Start drawing a box | `f` |
| Delete selected box | `x` · `Delete` · `Backspace` |
| Nudge selected box by 1px | `W` / `A` / `S` / `D` (up / left / down / right) |
| Nudge selected box by 4px | `Shift` + `W` / `A` / `S` / `D` |
| Cancel drawing / deselect | `Esc` |

### Zoom & pan

| Action | Hotkey |
|--------|--------|
| Zoom in | `mod+=` · `mod+Wheel Up` |
| Zoom out | `mod+-` · `mod+Wheel Down` |
| Fit / reset zoom | `mod+0` |
| Pan (when zoomed) | drag on empty canvas |
| Scroll vertically | `Wheel` |
| Scroll horizontally | `Shift+Wheel` |

**Mouse:** click a box to select it; drag its edges/corners to resize, or its body to move.
While drawing (`f`), drag to lay down a new box. Boxes smaller than 4px in either dimension are
discarded. With multiple classes, double-click a box to reassign its class.

**Class dialog** (shown after drawing / on double-click when there are ≥2 classes): number keys
`1`–`9` select a class, `Enter` confirms (Ok), `Esc` cancels.

Notes:
- Hotkeys are ignored while a text input or dialog is focused (except `Esc`).
- `Cmd/Ctrl+O`, `Cmd/Ctrl+S`, `Space`, `Shift+Space`, and `mod+Backspace` are registered on the
  native menu, so the OS owns those keys; the rest are handled in-app.

## Specs

Full design specs live in [`specs/`](./specs/) — see [`specs/README.md`](./specs/README.md) for
the index and build order, starting with [`00-overview.md`](./specs/00-overview.md).
