# 09 — Save, Autosave & Delete

## Purpose
Define when and how box edits are persisted to `labels.sqlite`, and the full delete-current-image
flow.

## Dependencies
- [02-data-model-and-db.md](./02-data-model-and-db.md) (`save_objects`, `delete_image`).
- [03-app-shell-and-state.md](./03-app-shell-and-state.md) (`dirty`, `saveStatus`, current image).
- [04-status-bar.md](./04-status-bar.md) (surfaces `saveStatus`).

## Save semantics
- A save writes **only the current image's** boxes, and **only when `dirty === true`**. If not
  dirty, every save trigger is a no-op (no DB write).
- On save:
  1. Set `saveStatus = 'saving'`.
  2. Call `save_objects(currentImage, boxes)` (replace-all, transactional — see
     [02](./02-data-model-and-db.md)). Pass the image size so `ensure_image_record` can run.
  3. On success: `markSaved()` — `dirty=false`, `saveStatus='saved'`, and replace local box ids
     with the persisted ids returned by the command.
  4. On failure: keep `dirty=true`, set `saveStatus='unsaved'`, surface an error.
- Saves are serialized — never run two `save_objects` for the same image concurrently (guard
  with an in-flight flag; if an edit happens during a save, mark dirty again and re-save after).

## Save triggers
A dirty current image is saved on **any** of:
- **Autosave timer:** every **5 seconds** (only fires a write when dirty).
- **Image change:** `selectImage` / `nextImage` / `prevImage` — save the outgoing image before
  loading the new one.
- **Dataset close:** `closeDataset`.
- **Open new dataset:** before switching datasets.
- **Explicit Save:** `mod+S` / File ▸ Save ([08](./08-menus-and-shortcuts.md)).

Implementation note: the 5s autosave is a single interval that checks `dirty` and saves if set.
Reset/keep it simple — it does not need to restart on each edit.

## Delete current image flow
Triggered by Image ▸ Delete current image / `mod+Backspace` ([08](./08-menus-and-shortcuts.md)).

1. (Optional but recommended) the current image's pending edits are irrelevant since it's being
   deleted — skip saving boxes for it.
2. Call `delete_image(currentImage)` which (see [02](./02-data-model-and-db.md)):
   - moves `images/<file>` → `trash/<file>` (creating `trash/` if needed, sibling of
     `images/`), and
   - deletes the `images` row + its `objects` rows in a transaction, **committed immediately**.
3. On success, update the store: remove the file from `imageFiles` and from `viewed`, then
   **select the next image** (the item now at the same index; if it was the last, select the
   new last; if the list is now empty, clear the canvas).

- No confirm dialog is specified for image deletion (the file is recoverable from `trash/`).
  Box-clear *does* confirm — see [06](./06-annotation-canvas.md).

## Acceptance criteria
- Editing then waiting ≥5s persists boxes; reopening the image shows them.
- Switching images persists the previous image's edits; clean images cause no DB writes.
- `saveStatus` reflects saved/unsaved/saving in the status bar.
- Deleting an image moves the file to `trash/`, removes its DB rows immediately, and selects
  the next image (or empties the canvas if none remain).
- No concurrent/duplicate writes for the same image.
