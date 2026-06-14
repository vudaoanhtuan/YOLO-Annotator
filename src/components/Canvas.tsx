import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getLastClassId, useAppStore } from "../store/useAppStore";
import { hasMod } from "../lib/platform";
import {
  clampRound,
  distanceToEdges,
  hitHandle,
  HANDLE_CURSOR,
  type HandleId,
  isInside,
  isValidSize,
  normalize,
  type Rect,
  resizeByHandle,
  translateClamped,
  CORNER_HIT,
  EDGE_HIT,
} from "../lib/geometry";
import { Transform, WHEEL_ZOOM_SENSITIVITY, zoomTowards } from "../lib/transform";
import { colorForClass } from "../lib/palette";
import type { Point, StoreBox } from "../lib/types";

type Drag =
  | { kind: "draw"; start: Point }
  | { kind: "pan"; startScreen: Point; startPan: Point }
  | { kind: "move"; index: number; start: Point; orig: StoreBox }
  | { kind: "resize"; index: number; handle: HandleId; orig: StoreBox; start: Point };

export function Canvas() {
  const containerRef = useRef<HTMLDivElement>(null);

  const imageSrc = useAppStore((s) => s.imageSrc);
  const imageSize = useAppStore((s) => s.imageSize);
  const boxes = useAppStore((s) => s.boxes);
  const selectedBoxIndex = useAppStore((s) => s.selectedBoxIndex);
  const classNames = useAppStore((s) => s.classNames);
  const mode = useAppStore((s) => s.mode);
  const zoom = useAppStore((s) => s.zoom);
  const pan = useAppStore((s) => s.pan);
  const viewport = useAppStore((s) => s.viewport);

  const setViewport = useAppStore((s) => s.setViewport);
  const selectBox = useAppStore((s) => s.selectBox);
  const deselect = useAppStore((s) => s.deselect);
  const requestClassForNewBox = useAppStore((s) => s.requestClassForNewBox);
  const requestEditClass = useAppStore((s) => s.requestEditClass);
  const updateBox = useAppStore((s) => s.updateBox);
  const stopDrawing = useAppStore((s) => s.stopDrawing);
  const setPan = useAppStore((s) => s.setPan);

  const dragRef = useRef<Drag | null>(null);
  const [draft, setDraft] = useState<Rect | null>(null); // in-progress drawn box
  const [live, setLive] = useState<{ index: number; rect: Rect } | null>(null); // move/resize preview
  const [cursor, setCursor] = useState("default");

  // Report viewport size to the store (drives Fit baseline).
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setViewport({ width: el.clientWidth, height: el.clientHeight });
    });
    ro.observe(el);
    setViewport({ width: el.clientWidth, height: el.clientHeight });
    return () => ro.disconnect();
  }, [setViewport]);

  // Cancel any in-progress preview when leaving drawing mode.
  useEffect(() => {
    if (mode !== "drawing") setDraft(null);
  }, [mode]);

  const hasImage = !!imageSrc && !!imageSize && viewport.width > 0;
  const t =
    imageSize && viewport.width > 0
      ? new Transform(viewport, imageSize, zoom, pan)
      : null;

  const screenPt = (e: { clientX: number; clientY: number }): Point => {
    const r = containerRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  // --- Hit testing -------------------------------------------------------
  // Resize target across ALL boxes: prefer corners, then nearest edge.
  function findResizeTarget(imgPt: Point): { index: number; handle: HandleId } | null {
    if (!t) return null;
    const tolEdge = EDGE_HIT / t.scale;
    const tolCorner = CORNER_HIT / t.scale;
    let best: { index: number; handle: HandleId; d: number } | null = null;
    for (let i = 0; i < boxes.length; i++) {
      const h = hitHandle(imgPt.x, imgPt.y, boxes[i], tolEdge, tolCorner);
      if (!h) continue;
      const d = distanceToEdges(imgPt.x, imgPt.y, boxes[i]) * t.scale;
      const corner = h.length === 2; // nw/ne/se/sw
      const bestCorner = best ? best.handle.length === 2 : false;
      // Prefer corners; among the same kind, prefer the nearest edge.
      if (!best || (corner && !bestCorner) || (corner === bestCorner && d < best.d)) {
        best = { index: i, handle: h, d };
      }
    }
    return best ? { index: best.index, handle: best.handle } : null;
  }

  function findBox(imgPt: Point): number | null {
    if (!t) return null;
    // Edge proximity (screen space) takes precedence.
    let best: { i: number; d: number } | null = null;
    boxes.forEach((b, i) => {
      const dScreen = distanceToEdges(imgPt.x, imgPt.y, b) * t.scale;
      if (dScreen <= EDGE_HIT && (!best || dScreen < best.d)) best = { i, d: dScreen };
    });
    if (best) return (best as { i: number }).i;
    // Otherwise topmost containing box (highest index = newest on top).
    for (let i = boxes.length - 1; i >= 0; i--) {
      if (isInside(imgPt.x, imgPt.y, boxes[i])) return i;
    }
    return null;
  }

  // --- Mouse interaction -------------------------------------------------
  const onMouseDown = (e: React.MouseEvent) => {
    if (!t || !imageSize || e.button !== 0) return;
    const sp = screenPt(e);
    const imgPt = t.screenToImage(sp);

    if (mode === "drawing") {
      dragRef.current = { kind: "draw", start: imgPt };
      setDraft(normalize(imgPt.x, imgPt.y, imgPt.x, imgPt.y));
      return;
    }

    // Resize: grab any box's edge/corner — selects + resizes in one gesture.
    const resize = findResizeTarget(imgPt);
    if (resize) {
      selectBox(resize.index);
      dragRef.current = { kind: "resize", index: resize.index, handle: resize.handle, orig: boxes[resize.index], start: imgPt };
      return;
    }

    const target = findBox(imgPt);
    if (target != null) {
      selectBox(target);
      dragRef.current = { kind: "move", index: target, start: imgPt, orig: boxes[target] };
      return;
    }

    // Empty space: deselect + pan.
    deselect();
    dragRef.current = { kind: "pan", startScreen: sp, startPan: pan };
    setCursor("grabbing");
  };

  // Double-click a box to reassign its class (only meaningful with >1 class).
  const onDoubleClick = (e: React.MouseEvent) => {
    if (!t || mode === "drawing" || e.button !== 0) return;
    const imgPt = t.screenToImage(screenPt(e));
    const target = findBox(imgPt);
    if (target != null) {
      selectBox(target);
      requestEditClass(target);
    }
  };

  const onMouseMove = (e: React.MouseEvent) => {
    if (!t || !imageSize) return;
    const sp = screenPt(e);
    const imgPt = t.screenToImage(sp);
    const drag = dragRef.current;

    if (!drag) {
      // Hover cursor feedback (idle mode).
      if (mode === "drawing") {
        setCursor("crosshair");
      } else {
        const tgt = findResizeTarget(imgPt);
        if (tgt) setCursor(HANDLE_CURSOR[tgt.handle]);
        else if (findBox(imgPt) != null) setCursor("move");
        else setCursor("default");
      }
      return;
    }

    switch (drag.kind) {
      case "draw":
        setDraft(normalize(drag.start.x, drag.start.y, imgPt.x, imgPt.y));
        break;
      case "move": {
        const dx = imgPt.x - drag.start.x;
        const dy = imgPt.y - drag.start.y;
        setLive({ index: drag.index, rect: translateClamped(drag.orig, dx, dy, imageSize) });
        break;
      }
      case "resize": {
        const dx = imgPt.x - drag.start.x;
        const dy = imgPt.y - drag.start.y;
        setLive({ index: drag.index, rect: resizeByHandle(drag.orig, drag.handle, dx, dy) });
        break;
      }
      case "pan":
        setPan({
          x: drag.startPan.x + (sp.x - drag.startScreen.x),
          y: drag.startPan.y + (sp.y - drag.startScreen.y),
        });
        break;
    }
  };

  const endDrag = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || !imageSize) {
      setCursor("default");
      return;
    }

    if (drag.kind === "draw") {
      if (draft) {
        const rect = clampRound(draft, imageSize);
        if (isValidSize(rect)) requestClassForNewBox(rect);
      }
      setDraft(null);
      stopDrawing();
    } else if (drag.kind === "move") {
      if (live) updateBox(drag.index, clampRound(live.rect, imageSize));
      setLive(null);
    } else if (drag.kind === "resize") {
      if (live) {
        const rect = clampRound(live.rect, imageSize);
        // Snap back if below the minimum size.
        updateBox(drag.index, isValidSize(rect) ? rect : drag.orig);
      }
      setLive(null);
    } else if (drag.kind === "pan") {
      setCursor("default");
    }
  };

  // --- Wheel (zoom / scroll) --------------------------------------------
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const store = useAppStore.getState();
      if (!store.imageSize || store.viewport.width === 0) return;
      if (hasMod(e)) {
        e.preventDefault();
        const sp = screenPt(e);
        // Continuous zoom proportional to deltaY: small per-event steps, so
        // trackpad momentum (deltaY decaying) zooms smoothly instead of jumping.
        const factor = Math.exp(-e.deltaY * WHEEL_ZOOM_SENSITIVITY);
        const newZoom = store.zoom * factor;
        const newPan = zoomTowards(sp, store.zoom, newZoom, store.viewport, store.imageSize, store.pan);
        store.setZoom(newZoom, newPan);
      } else if (e.shiftKey) {
        e.preventDefault();
        const d = e.deltaX || e.deltaY;
        store.panBy(-d, 0);
      } else {
        e.preventDefault();
        store.panBy(-e.deltaX, -e.deltaY);
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // --- Render ------------------------------------------------------------
  if (!hasImage || !t || !imageSize) {
    return (
      <div
        ref={containerRef}
        className="relative flex h-full w-full items-center justify-center overflow-hidden bg-canvas text-sm text-muted"
      >
        {imageSrc ? "" : "Open a dataset and select an image to begin."}
      </div>
    );
  }

  const contentW = imageSize.width * t.scale;
  const contentH = imageSize.height * t.scale;

  const hBar = scrollGeom(contentW, viewport.width, t.offsetX);
  const vBar = scrollGeom(contentH, viewport.height, t.offsetY);

  // Drag a scrollbar thumb -> pan. `axis` picks x/y; geometry maps thumb px to pan px.
  const startThumbDrag = (axis: "x" | "y") => (e: React.MouseEvent) => {
    e.stopPropagation();
    const content = axis === "x" ? contentW : contentH;
    const view = axis === "x" ? viewport.width : viewport.height;
    const len = thumbLen(content, view);
    const usable = view - len;
    const maxScroll = content - view;
    const startCoord = axis === "x" ? e.clientX : e.clientY;
    const startPan = axis === "x" ? pan.x : pan.y;
    const onMove = (ev: MouseEvent) => {
      const dPos = (axis === "x" ? ev.clientX : ev.clientY) - startCoord;
      const dScroll = usable > 0 ? (dPos / usable) * maxScroll : 0;
      const cur = useAppStore.getState().pan;
      setPan(axis === "x" ? { x: startPan - dScroll, y: cur.y } : { x: cur.x, y: startPan - dScroll });
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const renderRect = (i: number): Rect => (live && live.index === i ? live.rect : boxes[i]);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-canvas"
      style={{ cursor: mode === "drawing" ? "crosshair" : cursor }}
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={endDrag}
      onMouseLeave={endDrag}
      onDoubleClick={onDoubleClick}
    >
      <img
        src={imageSrc}
        draggable={false}
        alt=""
        className="pointer-events-none absolute max-w-none select-none"
        style={{ left: t.offsetX, top: t.offsetY, width: contentW, height: contentH }}
      />
      {boxes.map((b, i) => {
        const rect = renderRect(i);
        const tl = t.imageToScreen({ x: rect.xMin, y: rect.yMin });
        const w = (rect.xMax - rect.xMin) * t.scale;
        const h = (rect.yMax - rect.yMin) * t.scale;
        const selected = i === selectedBoxIndex;
        const color = colorForClass(b.classId);
        const showLabel = classNames.length > 1;
        return (
          <div
            key={i}
            className="pointer-events-none absolute"
            style={{
              left: tl.x,
              top: tl.y,
              width: w,
              height: h,
              borderColor: color,
              borderStyle: selected ? "dashed" : "solid",
              borderWidth: selected ? 3 : 2,
              backgroundColor: selected ? `${color}1a` : undefined,
            }}
          >
            {showLabel && (
              <span
                className="absolute left-0 top-0 max-w-full -translate-y-full truncate px-1 text-[11px] font-medium leading-tight text-white"
                style={{ backgroundColor: color }}
              >
                {classNames[b.classId] ?? `class ${b.classId}`}
              </span>
            )}
          </div>
        );
      })}
      {draft && (
        <DraftRect rect={draft} t={t} />
      )}
      {hBar && (
        <div className="pointer-events-none absolute bottom-1 left-0 right-0 h-2">
          <div
            className="pointer-events-auto absolute h-2 cursor-pointer rounded-full bg-black/40 hover:bg-black/60"
            style={{ left: hBar.pos, width: hBar.len }}
            onMouseDown={startThumbDrag("x")}
          />
        </div>
      )}
      {vBar && (
        <div className="pointer-events-none absolute right-1 top-0 bottom-0 w-2">
          <div
            className="pointer-events-auto absolute w-2 cursor-pointer rounded-full bg-black/40 hover:bg-black/60"
            style={{ top: vBar.pos, height: vBar.len }}
            onMouseDown={startThumbDrag("y")}
          />
        </div>
      )}
    </div>
  );
}

const MIN_THUMB = 24;

function thumbLen(content: number, view: number): number {
  return Math.max(MIN_THUMB, (view / content) * view);
}

/** Scrollbar thumb length + position (screen px) for one axis, or null if no overflow. */
function scrollGeom(content: number, view: number, offset: number): { len: number; pos: number } | null {
  if (content <= view + 0.5) return null;
  const len = thumbLen(content, view);
  const maxScroll = content - view;
  const scrolled = Math.min(maxScroll, Math.max(0, -offset));
  const pos = maxScroll > 0 ? (scrolled / maxScroll) * (view - len) : 0;
  return { len, pos };
}

function DraftRect({ rect, t }: { rect: Rect; t: Transform }) {
  const tl = t.imageToScreen({ x: rect.xMin, y: rect.yMin });
  const w = (rect.xMax - rect.xMin) * t.scale;
  const h = (rect.yMax - rect.yMin) * t.scale;
  // Preview in the last-chosen class color (defaults to class 0).
  const color = colorForClass(getLastClassId());
  return (
    <div
      className="pointer-events-none absolute border-2 border-dashed"
      style={{ left: tl.x, top: tl.y, width: w, height: h, borderColor: color, backgroundColor: `${color}1a` }}
    />
  );
}
