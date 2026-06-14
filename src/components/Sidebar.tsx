import { useEffect, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useAppStore } from "../store/useAppStore";

const ROW_HEIGHT = 30;

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points={dir === "right" ? "9 6 15 12 9 18" : "15 6 9 12 15 18"} />
    </svg>
  );
}

export function Sidebar() {
  const imageFiles = useAppStore((s) => s.imageFiles);
  const currentImage = useAppStore((s) => s.currentImage);
  const viewed = useAppStore((s) => s.viewed);
  const selectImage = useAppStore((s) => s.selectImage);
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);

  const parentRef = useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    count: imageFiles.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });

  // Auto-scroll the current image into view on keyboard/menu navigation.
  useEffect(() => {
    if (!currentImage) return;
    const idx = imageFiles.indexOf(currentImage);
    if (idx >= 0) virtualizer.scrollToIndex(idx, { align: "auto" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentImage]);

  return (
    <div className="flex h-full flex-col bg-surface">
      <div
        className={`flex shrink-0 items-center border-b border-line py-2 ${
          collapsed ? "justify-center pr-2.5" : "justify-between px-3"
        }`}
      >
        {!collapsed && (
          <span className="text-xs font-semibold uppercase tracking-wide text-muted">
            Images
          </span>
        )}
        <div className="flex items-center gap-2">
          {!collapsed && <span className="text-xs text-muted">{imageFiles.length}</span>}
          <button
            onClick={toggleSidebar}
            title={collapsed ? "Show image sidebar" : "Hide image sidebar"}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted outline-none transition-colors hover:bg-line/50 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent/40 active:scale-95"
          >
            <Chevron dir={collapsed ? "right" : "left"} />
          </button>
        </div>
      </div>
      <div
        ref={parentRef}
        className="scroll-always flex-1 overflow-y-auto overflow-x-hidden"
      >
        {imageFiles.length === 0 ? (
          <div className="p-3 text-sm text-muted">No images</div>
        ) : (
          <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
            {virtualizer.getVirtualItems().map((item) => {
              const file = imageFiles[item.index];
              const isViewed = viewed.has(file);
              const isCurrent = file === currentImage;
              return (
                <button
                  key={item.key}
                  onClick={() => void selectImage(file)}
                  title={file}
                  className={`absolute left-0 top-0 flex w-full items-center border-l-2 text-left text-sm ${
                    collapsed ? "justify-center pr-2.5" : "gap-2 px-3"
                  } ${
                    isCurrent
                      ? "border-accent bg-accent/25"
                      : "border-transparent hover:bg-line/50"
                  }`}
                  style={{ height: ROW_HEIGHT, transform: `translateY(${item.start}px)` }}
                >
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      isViewed ? "bg-viewed" : "bg-unviewed"
                    }`}
                  />
                  {!collapsed && (
                    <span
                      className={`truncate ${isViewed ? "text-ink" : "text-muted"} ${
                        isCurrent ? "font-medium" : ""
                      }`}
                    >
                      {file}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
