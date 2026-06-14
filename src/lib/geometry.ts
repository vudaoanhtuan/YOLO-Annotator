import type { ImageSize } from "./transform";
import type { StoreBox } from "./types";

export const MIN_BOX = 4; // min box size in image px (spec 06)
export const EDGE_HIT = 6; // edge grab tolerance in screen px
export const CORNER_HIT = 10; // corner grab zone in screen px

export type Rect = { xMin: number; yMin: number; xMax: number; yMax: number };

export type HandleId = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

/** Build a rect with min<max regardless of corner drag direction. */
export function normalize(x0: number, y0: number, x1: number, y1: number): Rect {
  return {
    xMin: Math.min(x0, x1),
    yMin: Math.min(y0, y1),
    xMax: Math.max(x0, x1),
    yMax: Math.max(y0, y1),
  };
}

/** Round to integers and clamp to [0,width] x [0,height]. */
export function clampRound(rect: Rect, size: ImageSize): Rect {
  const xMin = Math.round(Math.max(0, Math.min(rect.xMin, size.width)));
  const yMin = Math.round(Math.max(0, Math.min(rect.yMin, size.height)));
  const xMax = Math.round(Math.max(0, Math.min(rect.xMax, size.width)));
  const yMax = Math.round(Math.max(0, Math.min(rect.yMax, size.height)));
  return { xMin, yMin, xMax, yMax };
}

export function isValidSize(rect: Rect): boolean {
  return rect.xMax - rect.xMin >= MIN_BOX && rect.yMax - rect.yMin >= MIN_BOX;
}

/** Translate a box by (dx,dy) in image space, clamped to stay fully in bounds. */
export function translateClamped(box: StoreBox, dx: number, dy: number, size: ImageSize): Rect {
  const w = box.xMax - box.xMin;
  const h = box.yMax - box.yMin;
  let xMin = box.xMin + dx;
  let yMin = box.yMin + dy;
  xMin = Math.max(0, Math.min(xMin, size.width - w));
  yMin = Math.max(0, Math.min(yMin, size.height - h));
  return { xMin, yMin, xMax: xMin + w, yMax: yMin + h };
}

/**
 * Apply an image-space drag delta (dx,dy) from the grab point to a box's
 * grabbed edge(s), normalizing on flip. Delta-based (not absolute) so the
 * edge tracks the cursor's movement and never snaps when the grab point was
 * offset from the edge within the hit tolerance.
 */
export function resizeByHandle(box: StoreBox, handle: HandleId, dx: number, dy: number): Rect {
  let { xMin, yMin, xMax, yMax } = box;
  if (handle.includes("w")) xMin += dx;
  if (handle.includes("e")) xMax += dx;
  if (handle.includes("n")) yMin += dy;
  if (handle.includes("s")) yMax += dy;
  return normalize(xMin, yMin, xMax, yMax);
}

/**
 * Hit-test an image-space point against a box's edges/corners.
 * Corners take priority. tolEdge/tolCorner are in image-space units.
 * Returns the HandleId being grabbed (anywhere along an edge), or null.
 */
export function hitHandle(
  px: number,
  py: number,
  box: Rect,
  tolEdge: number,
  tolCorner: number,
): HandleId | null {
  const { xMin, yMin, xMax, yMax } = box;
  const nearL = Math.abs(px - xMin) <= tolCorner;
  const nearR = Math.abs(px - xMax) <= tolCorner;
  const nearT = Math.abs(py - yMin) <= tolCorner;
  const nearB = Math.abs(py - yMax) <= tolCorner;
  // Corners: near both a vertical and a horizontal edge near that corner.
  if (nearT && nearL) return "nw";
  if (nearT && nearR) return "ne";
  if (nearB && nearR) return "se";
  if (nearB && nearL) return "sw";
  // Edges: within tolEdge of an edge line and within the box's span on the other axis.
  const inX = px >= xMin - tolEdge && px <= xMax + tolEdge;
  const inY = py >= yMin - tolEdge && py <= yMax + tolEdge;
  if (inY && Math.abs(px - xMin) <= tolEdge) return "w";
  if (inY && Math.abs(px - xMax) <= tolEdge) return "e";
  if (inX && Math.abs(py - yMin) <= tolEdge) return "n";
  if (inX && Math.abs(py - yMax) <= tolEdge) return "s";
  return null;
}

export const HANDLE_CURSOR: Record<HandleId, string> = {
  nw: "nwse-resize",
  se: "nwse-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
};

/** Distance from point to a box's nearest edge (for edge-priority selection). */
export function distanceToEdges(px: number, py: number, box: Rect): number {
  const { xMin, yMin, xMax, yMax } = box;
  const inX = px >= xMin && px <= xMax;
  const inY = py >= yMin && py <= yMax;
  // Distance to each of the 4 edge segments.
  const dLeft = inY ? Math.abs(px - xMin) : Infinity;
  const dRight = inY ? Math.abs(px - xMax) : Infinity;
  const dTop = inX ? Math.abs(py - yMin) : Infinity;
  const dBottom = inX ? Math.abs(py - yMax) : Infinity;
  return Math.min(dLeft, dRight, dTop, dBottom);
}

export function isInside(px: number, py: number, box: Rect): boolean {
  return px >= box.xMin && px <= box.xMax && py >= box.yMin && py <= box.yMax;
}
