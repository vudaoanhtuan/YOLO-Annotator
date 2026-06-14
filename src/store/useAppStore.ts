import { create } from "zustand";
import * as cmd from "../lib/commands";
import { translateClamped, type Rect } from "../lib/geometry";
import { imageUrl, loadImageSize } from "../lib/image";
import {
  clampPan,
  clampZoom,
  MAX_ZOOM,
  MIN_ZOOM,
  ZOOM_STEP,
  type Viewport,
} from "../lib/transform";
import type { BoxInput, ExportSummary, Mode, Point, SaveStatus, StoreBox } from "../lib/types";

// Module-level save guards (serialize writes; spec 09).
let saveInFlight = false;
let editSeq = 0;
// Last class chosen in the class dialog, used to pre-select it next time.
let lastClassId = 0;

/** Pending class-picker dialog: assigning a class to a new box or editing an existing one. */
export type ClassDialog =
  | { mode: "new"; rect: Rect }
  | { mode: "edit"; index: number };

/** Export-to-YOLO dialog state machine (spec 10). `null` => dialog closed. */
export type ExportState =
  | { phase: "configuring"; outputDir: string }
  | { phase: "exporting"; done: number; total: number }
  | { phase: "done"; summary: ExportSummary }
  | { phase: "error"; message: string };

interface AppState {
  // dataset
  datasetDir: string | null;
  datasetName: string | null;
  imageFiles: string[];
  classNames: string[];
  viewed: Set<string>;

  // current image
  currentImage: string | null;
  imageSize: { width: number; height: number } | null;
  imageSrc: string | null;
  boxes: StoreBox[];
  selectedBoxIndex: number | null;
  classDialog: ClassDialog | null;
  exportState: ExportState | null;
  dirty: boolean;
  saveStatus: SaveStatus;
  error: string | null;

  // interaction
  mode: Mode;
  zoom: number;
  pan: Point;
  viewport: Viewport;
  sidebarCollapsed: boolean;

  // derived
  viewedCount: () => number;
  unviewedCount: () => number;
  totalCount: () => number;

  // dataset actions
  openDataset: (dir: string) => Promise<void>;
  closeDataset: () => Promise<void>;
  selectImage: (fileName: string) => Promise<void>;
  nextImage: () => void;
  prevImage: () => void;
  deleteCurrentImage: () => Promise<void>;

  // box actions
  addBox: (rect: Rect, classId: number) => void;
  updateBox: (index: number, rect: Rect) => void;
  setBoxClass: (index: number, classId: number) => void;
  nudgeSelectedBox: (dx: number, dy: number) => void;
  deleteSelectedBox: () => void;
  clearBoxes: () => void;
  selectBox: (index: number | null) => void;
  deselect: () => void;

  // class dialog
  requestClassForNewBox: (rect: Rect) => void;
  requestEditClass: (index: number) => void;
  confirmClass: (classId: number) => void;
  cancelClass: () => void;

  // export dialog
  openExportDialog: () => Promise<void>;
  setExportDir: (dir: string) => void;
  setExportProgress: (done: number, total: number) => void;
  runExport: () => Promise<void>;
  closeExportDialog: () => void;

  // mode
  startDrawing: () => void;
  stopDrawing: () => void;

  // ui
  toggleSidebar: () => void;

  // save
  saveCurrent: () => Promise<void>;

  // zoom/pan
  setViewport: (vp: Viewport) => void;
  setZoom: (zoom: number, anchorPan?: Point) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  fit: () => void;
  setPan: (pan: Point) => void;
  panBy: (dx: number, dy: number) => void;
}

function markEdit(set: (p: Partial<AppState>) => void, patch: Partial<AppState>) {
  editSeq += 1;
  set({ ...patch, dirty: true, saveStatus: "unsaved" });
}

export const useAppStore = create<AppState>((set, get) => ({
  datasetDir: null,
  datasetName: null,
  imageFiles: [],
  classNames: [],
  viewed: new Set(),

  currentImage: null,
  imageSize: null,
  imageSrc: null,
  boxes: [],
  selectedBoxIndex: null,
  classDialog: null,
  exportState: null,
  dirty: false,
  saveStatus: "saved",
  error: null,

  mode: "idle",
  zoom: 1,
  pan: { x: 0, y: 0 },
  viewport: { width: 0, height: 0 },
  sidebarCollapsed: true,

  viewedCount: () => get().viewed.size,
  unviewedCount: () => get().imageFiles.length - get().viewed.size,
  totalCount: () => get().imageFiles.length,

  openDataset: async (dir) => {
    // Save outgoing dirty image before switching datasets.
    await get().saveCurrent();
    try {
      const info = await cmd.openDataset(dir);
      set({
        datasetDir: info.datasetDir,
        datasetName: info.datasetName,
        imageFiles: info.imageFiles,
        classNames: info.classNames,
        viewed: new Set(),
        currentImage: null,
        imageSize: null,
        imageSrc: null,
        boxes: [],
        selectedBoxIndex: null,
        classDialog: null,
        dirty: false,
        saveStatus: "saved",
        mode: "idle",
        error: null,
      });
      if (info.imageFiles.length > 0) {
        await get().selectImage(info.imageFiles[0]);
      }
    } catch (e) {
      set({ error: String(e) });
    }
  },

  closeDataset: async () => {
    await get().saveCurrent();
    try {
      await cmd.closeDataset();
    } catch (e) {
      set({ error: String(e) });
    }
    set({
      datasetDir: null,
      datasetName: null,
      imageFiles: [],
      classNames: [],
      viewed: new Set(),
      currentImage: null,
      imageSize: null,
      imageSrc: null,
      boxes: [],
      selectedBoxIndex: null,
      classDialog: null,
      dirty: false,
      saveStatus: "saved",
      mode: "idle",
    });
  },

  selectImage: async (fileName) => {
    const { datasetDir, currentImage } = get();
    if (!datasetDir || fileName === currentImage) return;
    // Save the outgoing image first (spec 09).
    await get().saveCurrent();

    const src = imageUrl(datasetDir, fileName);
    try {
      const size = await loadImageSize(src);
      await cmd.ensureImageRecord(fileName, size.width, size.height);
      const persisted = await cmd.getObjects(fileName);
      const boxes: StoreBox[] = persisted.map((b) => ({
        id: b.id,
        classId: b.classId,
        xMin: b.xMin,
        yMin: b.yMin,
        xMax: b.xMax,
        yMax: b.yMax,
      }));
      const viewed = new Set(get().viewed);
      viewed.add(fileName);
      set({
        currentImage: fileName,
        imageSize: size,
        imageSrc: src,
        boxes,
        selectedBoxIndex: null,
        classDialog: null,
        dirty: false,
        saveStatus: "saved",
        mode: "idle",
        zoom: 1,
        pan: { x: 0, y: 0 },
        viewed,
        error: null,
      });
    } catch (e) {
      set({ error: String(e) });
    }
  },

  nextImage: () => {
    const { imageFiles, currentImage } = get();
    if (imageFiles.length === 0) return;
    const idx = currentImage ? imageFiles.indexOf(currentImage) : -1;
    const next = Math.min(imageFiles.length - 1, idx + 1);
    if (next !== idx) void get().selectImage(imageFiles[next]);
  },

  prevImage: () => {
    const { imageFiles, currentImage } = get();
    if (imageFiles.length === 0) return;
    const idx = currentImage ? imageFiles.indexOf(currentImage) : 0;
    const prev = Math.max(0, idx - 1);
    if (prev !== idx) void get().selectImage(imageFiles[prev]);
  },

  deleteCurrentImage: async () => {
    const { currentImage, imageFiles } = get();
    if (!currentImage) return;
    const idx = imageFiles.indexOf(currentImage);
    try {
      await cmd.deleteImage(currentImage); // skip saving boxes for a deleted image
    } catch (e) {
      set({ error: String(e) });
      return;
    }
    const remaining = imageFiles.filter((f) => f !== currentImage);
    const viewed = new Set(get().viewed);
    viewed.delete(currentImage);
    set({ imageFiles: remaining, viewed, dirty: false, saveStatus: "saved" });

    if (remaining.length === 0) {
      set({
        currentImage: null,
        imageSize: null,
        imageSrc: null,
        boxes: [],
        selectedBoxIndex: null,
      });
      return;
    }
    const nextIdx = Math.min(idx, remaining.length - 1);
    await get().selectImage(remaining[nextIdx]);
  },

  addBox: (rect, classId) => {
    const boxes = [...get().boxes, { id: null, classId, ...rect }];
    markEdit(set, { boxes, selectedBoxIndex: boxes.length - 1 });
  },

  updateBox: (index, rect) => {
    const boxes = get().boxes.slice();
    if (!boxes[index]) return;
    boxes[index] = { ...boxes[index], ...rect };
    markEdit(set, { boxes });
  },

  setBoxClass: (index, classId) => {
    const boxes = get().boxes.slice();
    if (!boxes[index]) return;
    boxes[index] = { ...boxes[index], classId };
    markEdit(set, { boxes });
  },

  nudgeSelectedBox: (dx, dy) => {
    const { boxes, selectedBoxIndex, imageSize } = get();
    if (selectedBoxIndex == null || !imageSize) return;
    const box = boxes[selectedBoxIndex];
    if (!box) return;
    const r = translateClamped(box, dx, dy, imageSize);
    const next = boxes.slice();
    next[selectedBoxIndex] = { ...box, ...r };
    markEdit(set, { boxes: next });
  },

  deleteSelectedBox: () => {
    const { boxes, selectedBoxIndex } = get();
    if (selectedBoxIndex == null) return;
    const next = boxes.filter((_, i) => i !== selectedBoxIndex);
    markEdit(set, { boxes: next, selectedBoxIndex: null });
  },

  clearBoxes: () => {
    if (get().boxes.length === 0) return;
    markEdit(set, { boxes: [], selectedBoxIndex: null });
  },

  selectBox: (index) => set({ selectedBoxIndex: index }),
  deselect: () => set({ selectedBoxIndex: null }),

  requestClassForNewBox: (rect) => {
    // Single (or no) class: skip the dialog and assign class 0 directly.
    if (get().classNames.length <= 1) {
      get().addBox(rect, 0);
      return;
    }
    set({ classDialog: { mode: "new", rect } });
  },

  requestEditClass: (index) => {
    if (get().classNames.length <= 1) return;
    if (!get().boxes[index]) return;
    set({ classDialog: { mode: "edit", index } });
  },

  confirmClass: (classId) => {
    const dialog = get().classDialog;
    if (!dialog) return;
    lastClassId = classId;
    if (dialog.mode === "new") {
      get().addBox(dialog.rect, classId);
    } else {
      get().setBoxClass(dialog.index, classId);
    }
    set({ classDialog: null });
  },

  cancelClass: () => set({ classDialog: null }),

  openExportDialog: async () => {
    const { datasetDir } = get();
    if (!datasetDir) return;
    // Flush any pending edits so the latest boxes are exported.
    await get().saveCurrent();
    set({ exportState: { phase: "configuring", outputDir: `${datasetDir}/labels` } });
  },

  setExportDir: (dir) => {
    const st = get().exportState;
    if (st?.phase !== "configuring") return;
    set({ exportState: { phase: "configuring", outputDir: dir } });
  },

  setExportProgress: (done, total) => {
    if (get().exportState?.phase !== "exporting") return;
    set({ exportState: { phase: "exporting", done, total } });
  },

  runExport: async () => {
    const st = get().exportState;
    if (st?.phase !== "configuring") return;
    const outputDir = st.outputDir;
    set({ exportState: { phase: "exporting", done: 0, total: 0 } });
    try {
      const summary = await cmd.exportYolo(outputDir);
      set({ exportState: { phase: "done", summary } });
    } catch (e) {
      set({ exportState: { phase: "error", message: String(e) } });
    }
  },

  closeExportDialog: () => set({ exportState: null }),

  startDrawing: () => set({ mode: "drawing", selectedBoxIndex: null }),
  stopDrawing: () => set({ mode: "idle" }),

  toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),

  saveCurrent: async () => {
    const { dirty, currentImage, imageSize } = get();
    if (!dirty || !currentImage || !imageSize) return;
    if (saveInFlight) return; // a save is running; autosave/dirty will re-trigger

    saveInFlight = true;
    const fileName = currentImage;
    const size = imageSize;
    const seqAtStart = editSeq;
    set({ saveStatus: "saving" });
    try {
      const payload: BoxInput[] = get().boxes.map((b) => ({
        classId: b.classId,
        xMin: b.xMin,
        yMin: b.yMin,
        xMax: b.xMax,
        yMax: b.yMax,
      }));
      const saved = await cmd.saveObjects(fileName, payload, size.width, size.height);
      saveInFlight = false;

      // Only commit "saved" state if still on the same image and no edits raced.
      if (get().currentImage === fileName && editSeq === seqAtStart) {
        const boxes: StoreBox[] = saved.map((b) => ({
          id: b.id,
          classId: b.classId,
          xMin: b.xMin,
          yMin: b.yMin,
          xMax: b.xMax,
          yMax: b.yMax,
        }));
        set({ boxes, dirty: false, saveStatus: "saved" });
      } else if (get().currentImage === fileName) {
        // Edits raced during save — stay dirty and re-save.
        set({ saveStatus: "unsaved" });
        void get().saveCurrent();
      }
    } catch (e) {
      saveInFlight = false;
      set({ dirty: true, saveStatus: "unsaved", error: String(e) });
    }
  },

  setViewport: (vp) => {
    const { imageSize, zoom, pan } = get();
    if (imageSize) {
      set({ viewport: vp, pan: clampPan(pan, vp, imageSize, zoom) });
    } else {
      set({ viewport: vp });
    }
  },

  setZoom: (zoom, anchorPan) => {
    const { imageSize, viewport } = get();
    const z = clampZoom(zoom);
    if (!imageSize) {
      set({ zoom: z });
      return;
    }
    const pan = clampPan(anchorPan ?? get().pan, viewport, imageSize, z);
    set({ zoom: z, pan });
  },

  zoomIn: () => get().setZoom(get().zoom * ZOOM_STEP),
  zoomOut: () => get().setZoom(get().zoom / ZOOM_STEP),
  fit: () => set({ zoom: 1, pan: { x: 0, y: 0 } }),

  setPan: (pan) => {
    const { imageSize, viewport, zoom } = get();
    if (!imageSize) return;
    set({ pan: clampPan(pan, viewport, imageSize, zoom) });
  },

  panBy: (dx, dy) => {
    const { pan } = get();
    get().setPan({ x: pan.x + dx, y: pan.y + dy });
  },
}));

/** Class index last chosen in the dialog, for pre-selecting it next time. */
export function getLastClassId(): number {
  return lastClassId;
}

export { MAX_ZOOM, MIN_ZOOM };
