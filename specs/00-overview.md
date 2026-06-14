# 00 — Overview

## Purpose
An offline desktop application for drawing object bounding boxes over images, producing
labels for training a YOLO object-detection model. It supports multiple classes (via an
optional `classes.txt`). The output is a per-dataset SQLite file that downstream tooling
consumes.

## Glossary
- **Dataset** — a directory containing an `images/` folder and a `labels.sqlite` file, plus an
  optional `classes.txt`.
- **Image** — a `.jpeg`/`.jpg` file inside `images/`.
- **Box / bounding box / bb** — an axis-aligned rectangle marking an object, stored as
  `(class_id, x_min, y_min, x_max, y_max)` integers in the **original image pixel space**.
- **Class** — an object category. Names come from `classes.txt` (one per line, 0-indexed);
  `class_id` references that index. With no `classes.txt` there is a single unknown class 0.
- **Viewed** — an image the user has opened during the **current session** (not persisted).
- **Dirty** — the current image has box edits not yet written to `labels.sqlite`.

## Dataset structure
```
<dataset_name>/
├── images/
│   ├── <image>.jpeg
│   ├── <image>.jpeg
│   └── ...
├── classes.txt       # optional; class names, one per line, 0-indexed
├── trash/            # created on first image deletion; holds deleted image files
└── labels.sqlite     # created by this tool on first open
```
- `labels.sqlite` holds two tables: `images` (file name + size) and `objects` (boxes, each with
  a `class_id`). See [02-data-model-and-db.md](./02-data-model-and-db.md).
- Opening a dataset must be fast: create `labels.sqlite` if missing, scan image files, and
  only insert a row into `images` lazily when the user first selects that image.

## Tech stack
- **Shell:** Tauri (Rust backend + webview frontend), targets **macOS** (primary dev) and
  **Windows** (also deployed). Use the latest stable Tauri v2.
- **Frontend:** TypeScript + React, **Zustand** for state, **Tailwind CSS** for styling.
- **DB:** Rust `rusqlite`, exposed to the frontend via Tauri commands.
- **Libraries:** `react-resizable-panels` (sidebar resize), `@tanstack/react-virtual`
  (image list virtualization).

## Conventions
- **Light theme only.** Define Tailwind color tokens once in [03](./03-app-shell-and-state.md).
- Code should be concise with sensible abstraction; comments concise.
- Cross-platform: use `Cmd` on macOS and `Ctrl` on Windows for the same shortcuts. A single
  modifier abstraction (`mod`) should map to the correct key per OS.
- All filesystem and DB mutations go through Rust Tauri commands, never the webview directly.

## Global hotkeys
`mod` = `Cmd` on macOS, `Ctrl` on Windows.

| Action | Hotkey | Spec |
|--------|--------|------|
| Open dataset | `mod+O` | [08](./08-menus-and-shortcuts.md) |
| Save | `mod+S` | [08](./08-menus-and-shortcuts.md), [09](./09-save-autosave-and-delete.md) |
| Next image | `Space` / `e` | [08](./08-menus-and-shortcuts.md) |
| Prev image | `Shift+Space` / `q` | [08](./08-menus-and-shortcuts.md) |
| Delete current image | `mod+Backspace` | [08](./08-menus-and-shortcuts.md), [09](./09-save-autosave-and-delete.md) |
| Start drawing box | `f` | [06](./06-annotation-canvas.md) |
| Delete selected box | `x` / `Delete` / `Backspace` | [06](./06-annotation-canvas.md) |
| Nudge selected box (1px / 4px) | `w`/`a`/`s`/`d` · `Shift+WASD` | [06](./06-annotation-canvas.md) |
| Cancel drawing / deselect | `Esc` | [06](./06-annotation-canvas.md) |
| Zoom in | `mod+=` / `mod+WheelUp` | [07](./07-zoom-and-pan.md) |
| Zoom out | `mod+-` / `mod+WheelDown` | [07](./07-zoom-and-pan.md) |
| Fit / reset zoom | `mod+0` | [07](./07-zoom-and-pan.md) |

## Spec map
See [README.md](./README.md) for the full index and build order.
