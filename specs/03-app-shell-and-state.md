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
- The sidebar is **collapsible** (defaults to collapsed on open). When collapsed it renders
  as a fixed thin strip (dots only — see [05](./05-image-sidebar.md)) outside the resizable
  `PanelGroup`; when expanded it uses the resizable panel. The collapse/expand toggle
  button lives in the sidebar's own header (always rendered).
- The status bar is a fixed-height full-width strip at the bottom (outside the panel group).
- Image navigation (Next/Prev/Delete) is provided by the **native Image menu**
  ([08](./08-menus-and-shortcuts.md)), not an in-app control. The header bar holds only the
  current image info and the box-editing / zoom buttons ([06](./06-annotation-canvas.md)).
- Light theme throughout. Define shared Tailwind tokens (background, border, text, accent
  green for "viewed", gray for "unviewed") in one place.

## Zustand store
A single store (`src/store/useAppStore.ts`). Suggested shape:

```ts
type ImageStatus = 'viewed' | 'unviewed';

type StoreBox = {
  id: number | null;   // null = locally created, not yet persisted
  classId: number;     // 0-indexed object class (see classes.txt / spec 06)
  xMin: number; yMin: number; xMax: number; yMax: number;
};

type SaveStatus = 'saved' | 'unsaved' | 'saving';

// Pending class picker: assign a class to a new box, or reassign an existing one.
type ClassDialog = { mode: 'new'; rect: Rect } | { mode: 'edit'; index: number };

interface AppState {
  // dataset
  datasetDir: string | null;
  datasetName: string | null;
  imageFiles: string[];                 // sorted base names
  classNames: string[];                 // from classes.txt; empty => single class
  viewed: Set<string>;                  // per-session only, not persisted

  // current image
  currentImage: string | null;
  imageSize: { width: number; height: number } | null;  // natural pixels
  boxes: StoreBox[];
  selectedBoxIndex: number | null;
  classDialog: ClassDialog | null;      // open class picker, or null
  dirty: boolean;                       // current image has unsaved edits
  saveStatus: SaveStatus;

  // interaction modes
  mode: 'idle' | 'drawing';
  zoom: number;                         // 1 = fit baseline; see spec 07
  pan: { x: number; y: number };
  sidebarCollapsed: boolean;            // in-memory UI state, default true (collapsed)

  // actions (see below)
}
```

### Core actions (other specs extend these)
- `openDataset(dir)` → calls `open_dataset`, resets state, sets `imageFiles` and `classNames`,
  selects first image. Triggers a save of the previous dataset's current image if dirty.
- `closeDataset()` → saves if dirty, calls `close_dataset`, clears state.
- `selectImage(fileName)`:
  1. If current image is dirty, save it first (see [09](./09-save-autosave-and-delete.md)).
  2. Set `currentImage`, mark it `viewed`.
  3. Load the image to get natural size, call `ensure_image_record`, call `get_objects`,
     populate `boxes` (each with its `classId`). Reset `selectedBoxIndex`, `mode='idle'`, fit
     zoom/pan.
- `nextImage()` / `prevImage()` → move within `imageFiles`, clamp at ends.
- Box mutations: `addBox(rect, classId)`, `updateBox(index, rect)`, `setBoxClass(index, classId)`,
  `deleteSelectedBox`, `clearBoxes` — each sets `dirty=true` and `saveStatus='unsaved'`.
  (Details in [06](./06-annotation-canvas.md).)
- Class picker: `requestClassForNewBox(rect)` (single-class → `addBox(rect, 0)`; else open
  dialog), `requestEditClass(index)`, `confirmClass(classId)`, `cancelClass()`.
- `markSaved()` → `dirty=false`, `saveStatus='saved'`, refresh box ids from save result.
- Selection: `selectBox(index)`, `deselect()`.
- Mode: `startDrawing()`, `stopDrawing()`.
- UI: `toggleSidebar()` → flips `sidebarCollapsed` (in-memory only, default collapsed).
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
