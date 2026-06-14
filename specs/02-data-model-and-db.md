# 02 — Data Model & DB

## Purpose
Define the `labels.sqlite` schema and the Rust `rusqlite` layer + Tauri commands that the
frontend uses for all dataset, image-record, and bounding-box persistence.

## Dependencies
- [01-project-setup.md](./01-project-setup.md) (Rust crate, `rusqlite` bundled).

## SQLite schema
Created automatically when a dataset is opened and `labels.sqlite` does not yet exist.

```sql
CREATE TABLE IF NOT EXISTS images (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  file_name TEXT    NOT NULL UNIQUE,   -- base name incl. extension, e.g. "img_001.jpeg"
  width     INTEGER NOT NULL,
  height    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS persons (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  image_id INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  x_min    INTEGER NOT NULL,
  y_min    INTEGER NOT NULL,
  x_max    INTEGER NOT NULL,
  y_max    INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_persons_image_id ON persons(image_id);
```
- Enable `PRAGMA foreign_keys = ON;` on every connection so cascade deletes work.
- Coordinates are integers in **original image pixel space**, with
  `0 <= x_min < x_max <= width` and `0 <= y_min < y_max <= height`.

## Conventions
- One connection per opened dataset, held in Tauri managed state (`Mutex<Option<Connection>>`
  or a small struct holding the connection + dataset paths). Commands error clearly if no
  dataset is open.
- All paths derive from the dataset root: `images/`, `trash/`, `labels.sqlite`.
- Commands return `serde`-serializable structs; errors returned as `Result<_, String>`.

## Tauri commands

### `open_dataset(dataset_dir: String) -> DatasetInfo`
1. Validate `dataset_dir/images/` exists.
2. Create/open `dataset_dir/labels.sqlite`; run schema DDL (idempotent).
3. Scan `images/` for files with extension `.jpeg`/`.jpg` (case-insensitive), sorted by file
   name (natural/lexicographic — pick lexicographic ascending).
4. Store connection + paths in managed state.
5. Return:
```ts
type DatasetInfo = {
  datasetDir: string;
  datasetName: string;     // last path segment
  imageFiles: string[];    // base names, sorted
}
```
- Do **not** insert image rows here — insertion is lazy (see `ensure_image_record`). This keeps
  open fast even for large datasets.

### `close_dataset() -> void`
- Flush/commit and drop the connection from managed state.

### `ensure_image_record(file_name: String, width: i64, height: i64) -> i64`
- Insert the image row if absent (`INSERT OR IGNORE`), then return its `id`.
- Called when the frontend first selects an image (it knows the decoded image size). The
  size is the image's natural pixel dimensions.

### `get_persons(file_name: String) -> Box[]`
- Return all boxes for the image (empty if the image row doesn't exist yet).
```ts
type Box = { id: number; xMin: number; yMin: number; xMax: number; yMax: number }
```

### `save_persons(file_name: String, boxes: BoxInput[]) -> Box[]`
- Replace-all semantics within a transaction:
  1. `ensure_image_record` for `file_name` (frontend passes the size too, or it is already
     present — accept an optional `width`/`height` or require the row to exist).
  2. `DELETE FROM persons WHERE image_id = ?`.
  3. Insert each box (clamped + validated server-side; reject/skip degenerate boxes where
     `x_max <= x_min` or `y_max <= y_min`).
  4. Commit.
- Return the persisted boxes with their new ids (frontend refreshes local ids).
```ts
type BoxInput = { xMin: number; yMin: number; xMax: number; yMax: number }
```

### `delete_image(file_name: String) -> void`
- Atomic-as-possible deletion (see [09](./09-save-autosave-and-delete.md)):
  1. Create `dataset_dir/trash/` if missing.
  2. Move `images/<file_name>` → `trash/<file_name>` (on name collision, append a numeric
     suffix). Use a rename; fall back to copy+remove across volumes.
  3. In a transaction: delete the `persons` rows (via cascade or explicit) and the `images`
     row for that file. Commit.

## Acceptance criteria
- Opening a fresh dataset creates a valid `labels.sqlite` with both tables and the index.
- Scanning returns only `.jpeg`/`.jpg`, sorted, base names only.
- `ensure_image_record` is idempotent; `save_persons` replaces boxes transactionally and
  returns fresh ids.
- `delete_image` moves the file to `trash/` and removes all DB rows for it.
- Foreign-key cascade verified: deleting an image removes its persons.
