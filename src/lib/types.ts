export type ImageStatus = "viewed" | "unviewed";

export type SaveStatus = "saved" | "unsaved" | "saving";

export type Mode = "idle" | "drawing";

/** Box as held in the store. `id === null` => locally created, not yet persisted. */
export type StoreBox = {
  id: number | null;
  classId: number;
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
};

/** Box returned from the DB (always has an id). */
export type PersistedBox = {
  id: number;
  classId: number;
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
};

export type BoxInput = {
  classId: number;
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
};

export type DatasetInfo = {
  datasetDir: string;
  datasetName: string;
  imageFiles: string[];
  /** Class names from `classes.txt` (0-indexed). Empty when the file is absent. */
  classNames: string[];
};

/** A 2D point. Used for both image- and screen-space coordinates. */
export type Point = { x: number; y: number };

/** Result of a YOLO export (spec 10). */
export type ExportSummary = {
  fileCount: number;
  boxCount: number;
};

/** Progress payload emitted during a YOLO export (spec 10). */
export type ExportProgress = {
  done: number;
  total: number;
};
