import type { Point } from "./types";

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 40;
export const ZOOM_STEP = 1.1;
/** Per-wheel-event zoom sensitivity (continuous, proportional to deltaY). */
export const WHEEL_ZOOM_SENSITIVITY = 0.0015;
/** Extra blank space (screen px) allowed on each side when the image overflows. */
export const PAN_MARGIN = 120;

export type Viewport = { width: number; height: number };
export type ImageSize = { width: number; height: number };

/**
 * The image <-> screen mapping for the current zoom + pan.
 * `zoom === 1` is the fit baseline (image fully contained, centered).
 */
export class Transform {
  readonly scale: number; // image px -> screen px
  readonly offsetX: number; // screen x of image (0,0)
  readonly offsetY: number;

  constructor(
    public readonly viewport: Viewport,
    public readonly image: ImageSize,
    public readonly zoom: number,
    public readonly pan: Point,
  ) {
    const fit = Math.min(viewport.width / image.width, viewport.height / image.height) || 1;
    this.scale = fit * zoom;
    const contentW = image.width * this.scale;
    const contentH = image.height * this.scale;
    this.offsetX = (viewport.width - contentW) / 2 + pan.x;
    this.offsetY = (viewport.height - contentH) / 2 + pan.y;
  }

  imageToScreen(p: Point): Point {
    return { x: this.offsetX + p.x * this.scale, y: this.offsetY + p.y * this.scale };
  }

  screenToImage(p: Point): Point {
    return { x: (p.x - this.offsetX) / this.scale, y: (p.y - this.offsetY) / this.scale };
  }
}

/**
 * Clamp pan so the image cannot be dragged out of view. When the content is
 * smaller than the viewport on an axis, that axis is forced to centered (0).
 */
export function clampPan(
  pan: Point,
  viewport: Viewport,
  image: ImageSize,
  zoom: number,
): Point {
  const fit = Math.min(viewport.width / image.width, viewport.height / image.height) || 1;
  const scale = fit * zoom;
  const contentW = image.width * scale;
  const contentH = image.height * scale;
  const maxX = contentW > viewport.width ? (contentW - viewport.width) / 2 + PAN_MARGIN : 0;
  const maxY = contentH > viewport.height ? (contentH - viewport.height) / 2 + PAN_MARGIN : 0;
  return {
    x: Math.min(maxX, Math.max(-maxX, pan.x)),
    y: Math.min(maxY, Math.max(-maxY, pan.y)),
  };
}

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/**
 * Compute the new pan that keeps `anchor` (screen point) stable when changing
 * zoom from `oldZoom` to `newZoom`.
 */
export function zoomTowards(
  anchor: Point,
  oldZoom: number,
  newZoom: number,
  viewport: Viewport,
  image: ImageSize,
  pan: Point,
): Point {
  const before = new Transform(viewport, image, oldZoom, pan);
  const imgPt = before.screenToImage(anchor);
  // Solve for pan so that imgPt maps back to `anchor` at newZoom.
  const fit = Math.min(viewport.width / image.width, viewport.height / image.height) || 1;
  const scale = fit * newZoom;
  const baseX = (viewport.width - image.width * scale) / 2;
  const baseY = (viewport.height - image.height * scale) / 2;
  return {
    x: anchor.x - imgPt.x * scale - baseX,
    y: anchor.y - imgPt.y * scale - baseY,
  };
}
