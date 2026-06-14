# 05 — Image Sidebar

## Purpose
A virtualized, scrollable list of every image in the dataset, showing per-session view status
and letting the user select the image to annotate.

## Dependencies
- [03-app-shell-and-state.md](./03-app-shell-and-state.md) (store, resizable panel slot).
- [02-data-model-and-db.md](./02-data-model-and-db.md) (selection triggers `ensure_image_record`
  + `get_objects` via the store action).

## Scope
- Render `imageFiles` as a vertical list inside the resizable left panel.
- Use **`@tanstack/react-virtual`** so datasets with thousands of images stay performant.
- Always show a scrollbar when the list overflows the panel height (do not auto-hide).
- The sidebar is **collapsible** to a thin dots-only strip and **defaults to collapsed**
  on app open.

## Requirements

### Row rendering
Each row shows a small **status dot** + the image file name:
- **Unviewed:** gray dot, gray text.
- **Viewed:** green dot, normal (dark) text.
- View status comes from `viewed.has(fileName)` in the store (per-session, not persisted).
- The **currently selected** image row is visually highlighted (e.g. light accent background),
  independent of viewed status.

### Collapsed mode
- The sidebar can be collapsed to a thin fixed-width strip (default state on open).
- Collapsed rows show **only the status dot** (no filename); dot color still reflects
  viewed/unviewed, and the current image's row stays highlighted.
- Hovering a dot shows the filename via the row's `title` tooltip; clicking still selects
  the image (`selectImage`).
- The always-visible scrollbar must **not overlap the dot** — reserve a right gutter equal
  to the scrollbar width so the dot sits clear of the scrollbar thumb.
- Expanded mode is the dot + filename resizable list described above.
- A toggle button in the **sidebar's own header** collapses/expands it (backed by the
  `sidebarCollapsed` store state / `toggleSidebar` action — see
  [03](./03-app-shell-and-state.md)). The sidebar header always renders (even when
  collapsed) so the toggle is reachable in both states.

### Interaction
- Clicking a row calls `selectImage(fileName)` (store), which:
  marks it viewed → loads natural size → `ensure_image_record` → `get_objects` → populates
  boxes. See [03](./03-app-shell-and-state.md).
- The list should auto-scroll the current image into view when selection changes via
  keyboard/menu (Next/Prev — [08](./08-menus-and-shortcuts.md)).

### Virtualization & scrolling
- Fixed row height (e.g. ~28–32px) for simple virtual measurement.
- Container fills the panel height; vertical scroll only.
- Always-visible scrollbar on overflow (style via CSS; do not rely on OS overlay scrollbars
  that hide). Light-theme scrollbar styling.

## Acceptance criteria
- A dataset with 5,000+ images scrolls smoothly (only visible rows mounted).
- Dot color and text color correctly reflect viewed/unviewed; selected row is highlighted.
- Selecting a row loads that image and its boxes into the canvas.
- Scrollbar is visible whenever the list overflows.
- Sidebar defaults to collapsed on app open; collapsed mode shows only dots with the
  scrollbar clear of the dots.
- The sidebar-header toggle expands and collapses the sidebar; selection, highlight, and
  auto-scroll work in both modes.
