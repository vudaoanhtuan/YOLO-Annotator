# 04 — Status Bar

## Purpose
A full-width strip at the bottom of the window summarizing the open dataset, image view
progress, and save state.

## Dependencies
- [03-app-shell-and-state.md](./03-app-shell-and-state.md) (store + layout slot).

## Scope
A single read-only component subscribing to the store. No actions originate here.

## Requirements
Display, left-to-right (implementer may group/order sensibly):

- **Dataset:** `datasetName` (or "No dataset" when none is open).
- **Image:** current image position as `currentIndex + 1 / totalCount` (1-based; the index is
  `imageFiles.indexOf(currentImage)`). Show "—" for the position when no image is selected.
- **Viewed:** `viewedCount` (green-tinted dot/text to match the sidebar's viewed color).
- **Unviewed:** `unviewedCount` (gray-tinted to match sidebar).
- **Save status:** derived from `saveStatus`:
  - `saved` → "Saved" (neutral/muted).
  - `unsaved` → "Unsaved changes" (amber/attention).
  - `saving` → "Saving" (transient).

## Behavior
- All values are derived from the store; the bar updates live as the user views images and
  edits boxes.
- When no dataset is open, show a minimal placeholder ("No dataset — File ▸ Open").
- Fixed height, light background, top border, small muted text. Truncate the dataset name if
  long (title attribute shows the full path).

## Acceptance criteria
- Counts match the sidebar and update immediately when an image is first viewed.
- The current-image position is 1-based and updates as the user navigates (Next/Prev,
  sidebar click); it shows "— / total" when nothing is selected.
- Save status transitions saved → unsaved on edit, → saving during a save, → saved after.
- Layout stays single-line and does not overflow at small window widths.
