# 03 — App Shell & State

## Purpose
Define the overall window layout and the single Zustand store that every other UI spec reads
from and dispatches actions to.

## Dependencies
- [01-project-setup.md](./01-project-setup.md) (React + Zustand + Tailwind + panels lib).
- [02-data-model-and-db.md](./02-data-model-and-db.md) (command wrappers).

## Layout
```
┌────────────────────────────────────────────────────────────┐
│  Window                                                    │
│ ┌────────────┬───────────────────────────────────────────┐ │
│ │            │  Header bar (image name, box count, btns) │ │  ← spec 06
│ │  Sidebar   ├───────────────────────────────────────────┤ │
│ │  (spec 05) │  Annotation canvas (specs 06–07)          │ │
│ │            │                                           │ │
│ └────────────┴───────────────────────────────────────────┘ │
│  Status bar (spec 04)                                      │  ← full width, bottom
└────────────────────────────────────────────────────────────┘
```
- Use **`react-resizable-panels`** for the horizontal split: left sidebar (resizable, with a
  min/max width and a sensible default ~280px) and the main area.
- The status bar is a fixed-height full-width strip at the bottom (outside the panel group).
- The Image menu (in-app, [08](./08-menus-and-shortcuts.md)) lives in the header bar area or a
  thin top toolbar — implementer's choice, but it must be reachable without native menus.
- Light theme throughout. Define shared Tailwind tokens (background, border, text, accent
  green for "viewed", gray for "unviewed") in one place.

## Zustand store
A single store (`src/store/useAppStore.ts`). Suggested shape:

```ts
type ImageStatus = 'viewed' | 'unviewed';

type StoreBox = {
  id: number | null;   // null = locally created, not yet persisted
  xMin: number; yMin: number; xMax: number; yMax: number;
};

type SaveStatus = 'saved' | 'unsaved' | 'saving';

interface AppState {
  // dataset
  datasetDir: string | null;
  datasetName: string | null;
  imageFiles: string[];                 // sorted base names
  viewed: Set<string>;                  // per-session only, not persisted

  // current image
  currentImage: string | null;
  imageSize: { width: number; height: number } | null;  // natural pixels
  boxes: StoreBox[];
  selectedBoxIndex: number | null;
  dirty: boolean;                       // current image has unsaved edits
  saveStatus: SaveStatus;

  // interaction modes
  mode: 'idle' | 'drawing';
  zoom: number;                         // 1 = fit baseline; see spec 07
  pan: { x: number; y: number };

  // actions (see below)
}
```

### Core actions (other specs extend these)
- `openDataset(dir)` → calls `open_dataset`, resets state, sets `imageFiles`, selects first
  image. Triggers a save of the previous dataset's current image if dirty.
- `closeDataset()` → saves if dirty, calls `close_dataset`, clears state.
- `selectImage(fileName)`:
  1. If current image is dirty, save it first (see [09](./09-save-autosave-and-delete.md)).
  2. Set `currentImage`, mark it `viewed`.
  3. Load the image to get natural size, call `ensure_image_record`, call `get_persons`,
     populate `boxes`. Reset `selectedBoxIndex`, `mode='idle'`, fit zoom/pan.
- `nextImage()` / `prevImage()` → move within `imageFiles`, clamp at ends.
- Box mutations: `addBox`, `updateBox(index, box)`, `deleteSelectedBox`, `clearBoxes` — each
  sets `dirty=true` and `saveStatus='unsaved'`. (Details in [06](./06-annotation-canvas.md).)
- `markSaved()` → `dirty=false`, `saveStatus='saved'`, refresh box ids from save result.
- Selection: `selectBox(index)`, `deselect()`.
- Mode: `startDrawing()`, `stopDrawing()`.
- Zoom/pan setters (see [07](./07-zoom-and-pan.md)).

### Derived values
- `viewedCount = viewed.size`, `unviewedCount = imageFiles.length - viewed.size`,
  `totalCount = imageFiles.length` (used by [04](./04-status-bar.md)).

## Notes
- Keep filesystem/DB calls in thin wrappers under `src/lib/` (`invoke(...)` typed helpers); the
  store calls those wrappers, components call store actions.
- `viewed` is a `Set<string>`; ensure Zustand updates create a new Set so subscribers re-render.

## Acceptance criteria
- App renders the three regions with a draggable sidebar divider.
- Store exposes the documented state + actions; selecting an image updates current image,
  view status, and loads boxes.
- No persisted view status across app restarts (in-memory Set only).
