use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

/// An open dataset: its SQLite connection plus resolved paths.
pub struct Dataset {
    pub conn: Connection,
    pub root: PathBuf,
    pub images_dir: PathBuf,
}

/// Tauri-managed state. `None` until a dataset is opened.
#[derive(Default)]
pub struct DbState(pub Mutex<Option<Dataset>>);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DatasetInfo {
    pub dataset_dir: String,
    pub dataset_name: String,
    pub image_files: Vec<String>,
    /// Class names from `classes.txt` (0-indexed). Empty when the file is absent.
    pub class_names: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BoxRow {
    pub id: i64,
    pub class_id: i64,
    pub x_min: i64,
    pub y_min: i64,
    pub x_max: i64,
    pub y_max: i64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BoxInput {
    pub class_id: i64,
    pub x_min: i64,
    pub y_min: i64,
    pub x_max: i64,
    pub y_max: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportSummary {
    pub file_count: i64,
    pub box_count: i64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct ExportProgress {
    done: i64,
    total: i64,
}

const SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS images (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  file_name TEXT    NOT NULL UNIQUE,
  width     INTEGER NOT NULL,
  height    INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS objects (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  image_id INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  class_id INTEGER NOT NULL DEFAULT 0,
  x_min    INTEGER NOT NULL,
  y_min    INTEGER NOT NULL,
  x_max    INTEGER NOT NULL,
  y_max    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_objects_image_id ON objects(image_id);
";

/// Read `classes.txt` from the dataset root: one class name per non-empty line,
/// 0-indexed. Returns an empty vec if the file is absent or unreadable.
fn read_class_names(root: &Path) -> Vec<String> {
    match fs::read_to_string(root.join("classes.txt")) {
        Ok(contents) => contents
            .lines()
            .map(|l| l.trim().to_string())
            .filter(|l| !l.is_empty())
            .collect(),
        Err(_) => Vec::new(),
    }
}

fn is_image(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.ends_with(".jpeg") || lower.ends_with(".jpg")
}

/// Run a closure with the open dataset, or error if none is open.
fn with_dataset<T>(
    state: &DbState,
    f: impl FnOnce(&Dataset) -> Result<T, String>,
) -> Result<T, String> {
    let guard = state.0.lock().map_err(|e| e.to_string())?;
    let ds = guard.as_ref().ok_or("No dataset is open")?;
    f(ds)
}

fn image_id(conn: &Connection, file_name: &str) -> rusqlite::Result<Option<i64>> {
    conn.query_row(
        "SELECT id FROM images WHERE file_name = ?1",
        params![file_name],
        |r| r.get(0),
    )
    .map(Some)
    .or_else(|e| match e {
        rusqlite::Error::QueryReturnedNoRows => Ok(None),
        other => Err(other),
    })
}

#[tauri::command]
pub fn open_dataset(
    app: tauri::AppHandle,
    state: tauri::State<DbState>,
    dataset_dir: String,
) -> Result<DatasetInfo, String> {
    use tauri::Manager;

    let root = PathBuf::from(&dataset_dir);
    let images_dir = root.join("images");
    if !images_dir.is_dir() {
        return Err(format!("No images/ folder in {}", root.display()));
    }

    // Allow the webview to load images from this dataset via the asset protocol.
    app.asset_protocol_scope()
        .allow_directory(&images_dir, true)
        .map_err(|e| e.to_string())?;

    let conn = Connection::open(root.join("labels.sqlite")).map_err(|e| e.to_string())?;
    conn.execute_batch("PRAGMA foreign_keys = ON;").map_err(|e| e.to_string())?;
    conn.execute_batch(SCHEMA).map_err(|e| e.to_string())?;

    let mut image_files: Vec<String> = fs::read_dir(&images_dir)
        .map_err(|e| e.to_string())?
        .filter_map(|entry| entry.ok())
        .filter_map(|entry| entry.file_name().into_string().ok())
        .filter(|name| is_image(name))
        .collect();
    image_files.sort();

    let dataset_name = root
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_string();

    let class_names = read_class_names(&root);

    *state.0.lock().map_err(|e| e.to_string())? = Some(Dataset {
        conn,
        root: root.clone(),
        images_dir,
    });

    Ok(DatasetInfo {
        dataset_dir,
        dataset_name,
        image_files,
        class_names,
    })
}

#[tauri::command]
pub fn close_dataset(state: tauri::State<DbState>) -> Result<(), String> {
    // Dropping the Connection commits/flushes and releases the file.
    *state.0.lock().map_err(|e| e.to_string())? = None;
    Ok(())
}

#[tauri::command]
pub fn ensure_image_record(
    state: tauri::State<DbState>,
    file_name: String,
    width: i64,
    height: i64,
) -> Result<i64, String> {
    with_dataset(&state, |ds| {
        ds.conn
            .execute(
                "INSERT OR IGNORE INTO images (file_name, width, height) VALUES (?1, ?2, ?3)",
                params![file_name, width, height],
            )
            .map_err(|e| e.to_string())?;
        image_id(&ds.conn, &file_name)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| "Failed to ensure image record".to_string())
    })
}

#[tauri::command]
pub fn get_objects(state: tauri::State<DbState>, file_name: String) -> Result<Vec<BoxRow>, String> {
    with_dataset(&state, |ds| {
        let id = match image_id(&ds.conn, &file_name).map_err(|e| e.to_string())? {
            Some(id) => id,
            None => return Ok(Vec::new()),
        };
        let mut stmt = ds
            .conn
            .prepare("SELECT id, class_id, x_min, y_min, x_max, y_max FROM objects WHERE image_id = ?1 ORDER BY id")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![id], |r| {
                Ok(BoxRow {
                    id: r.get(0)?,
                    class_id: r.get(1)?,
                    x_min: r.get(2)?,
                    y_min: r.get(3)?,
                    x_max: r.get(4)?,
                    y_max: r.get(5)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|e| e.to_string())?;
        Ok(rows)
    })
}

#[tauri::command]
pub fn save_objects(
    state: tauri::State<DbState>,
    file_name: String,
    boxes: Vec<BoxInput>,
    width: Option<i64>,
    height: Option<i64>,
) -> Result<Vec<BoxRow>, String> {
    let mut guard = state.0.lock().map_err(|e| e.to_string())?;
    let ds = guard.as_mut().ok_or("No dataset is open")?;
    let tx = ds.conn.transaction().map_err(|e| e.to_string())?;

    // Ensure the image row exists. If absent we need a size.
    let id = match image_id(&tx, &file_name).map_err(|e| e.to_string())? {
        Some(id) => id,
        None => {
            let (w, h) = match (width, height) {
                (Some(w), Some(h)) => (w, h),
                _ => return Err(format!("Image record for {file_name} missing and no size given")),
            };
            tx.execute(
                "INSERT OR IGNORE INTO images (file_name, width, height) VALUES (?1, ?2, ?3)",
                params![file_name, w, h],
            )
            .map_err(|e| e.to_string())?;
            image_id(&tx, &file_name)
                .map_err(|e| e.to_string())?
                .ok_or("Failed to create image record")?
        }
    };

    tx.execute("DELETE FROM objects WHERE image_id = ?1", params![id])
        .map_err(|e| e.to_string())?;

    {
        let mut insert = tx
            .prepare("INSERT INTO objects (image_id, class_id, x_min, y_min, x_max, y_max) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
            .map_err(|e| e.to_string())?;
        for b in &boxes {
            // Skip degenerate boxes server-side.
            if b.x_max <= b.x_min || b.y_max <= b.y_min {
                continue;
            }
            insert
                .execute(params![id, b.class_id, b.x_min, b.y_min, b.x_max, b.y_max])
                .map_err(|e| e.to_string())?;
        }
    }

    // Read back the persisted rows (fresh ids) before committing.
    let saved = {
        let mut stmt = tx
            .prepare("SELECT id, class_id, x_min, y_min, x_max, y_max FROM objects WHERE image_id = ?1 ORDER BY id")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![id], |r| {
                Ok(BoxRow {
                    id: r.get(0)?,
                    class_id: r.get(1)?,
                    x_min: r.get(2)?,
                    y_min: r.get(3)?,
                    x_max: r.get(4)?,
                    y_max: r.get(5)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|e| e.to_string())?;
        rows
    };

    tx.commit().map_err(|e| e.to_string())?;
    Ok(saved)
}

/// Move a file into `trash/`, appending a numeric suffix on name collision.
fn move_to_trash(trash_dir: &Path, src: &Path, file_name: &str) -> Result<(), String> {
    fs::create_dir_all(trash_dir).map_err(|e| e.to_string())?;
    let mut dest = trash_dir.join(file_name);
    if dest.exists() {
        let path = Path::new(file_name);
        let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or(file_name);
        let ext = path.extension().and_then(|s| s.to_str());
        let mut n = 1;
        loop {
            let candidate = match ext {
                Some(ext) => format!("{stem}_{n}.{ext}"),
                None => format!("{stem}_{n}"),
            };
            dest = trash_dir.join(candidate);
            if !dest.exists() {
                break;
            }
            n += 1;
        }
    }
    // Try rename; fall back to copy+remove across volumes.
    if fs::rename(src, &dest).is_err() {
        fs::copy(src, &dest).map_err(|e| e.to_string())?;
        fs::remove_file(src).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Convert a box (pixel space) to a YOLO line, normalized to [0,1].
fn yolo_line(class_id: i64, x_min: i64, y_min: i64, x_max: i64, y_max: i64, w: f64, h: f64) -> String {
    let cx = (x_min + x_max) as f64 / 2.0 / w;
    let cy = (y_min + y_max) as f64 / 2.0 / h;
    let bw = (x_max - x_min) as f64 / w;
    let bh = (y_max - y_min) as f64 / h;
    format!("{class_id} {cx:.6} {cy:.6} {bw:.6} {bh:.6}")
}

/// Export every image in `images/` to a YOLO `<stem>.txt` in `output_dir`, normalized to [0,1].
/// Images with no boxes (including never-opened images, which have no DB record) get an empty
/// file. Always overwrites. Emits `export_progress` events as files are written.
///
/// Declared `(async)` so this potentially slow file I/O runs off the main thread and does not
/// freeze the webview.
#[tauri::command(async)]
pub fn export_yolo(
    app: tauri::AppHandle,
    state: tauri::State<DbState>,
    output_dir: String,
) -> Result<ExportSummary, String> {
    use tauri::Emitter;

    with_dataset(&state, |ds| {
        let out = PathBuf::from(&output_dir);
        fs::create_dir_all(&out).map_err(|e| e.to_string())?;

        let mut files: Vec<String> = fs::read_dir(&ds.images_dir)
            .map_err(|e| e.to_string())?
            .filter_map(|entry| entry.ok())
            .filter_map(|entry| entry.file_name().into_string().ok())
            .filter(|name| is_image(name))
            .collect();
        files.sort();
        let total = files.len() as i64;

        let mut box_count: i64 = 0;
        let mut done: i64 = 0;
        for file_name in &files {
            let mut content = String::new();
            if let Some(id) = image_id(&ds.conn, file_name).map_err(|e| e.to_string())? {
                let (w, h): (i64, i64) = ds
                    .conn
                    .query_row(
                        "SELECT width, height FROM images WHERE id = ?1",
                        params![id],
                        |r| Ok((r.get(0)?, r.get(1)?)),
                    )
                    .map_err(|e| e.to_string())?;
                let mut stmt = ds
                    .conn
                    .prepare("SELECT class_id, x_min, y_min, x_max, y_max FROM objects WHERE image_id = ?1 ORDER BY id")
                    .map_err(|e| e.to_string())?;
                let rows = stmt
                    .query_map(params![id], |r| {
                        Ok((
                            r.get::<_, i64>(0)?,
                            r.get::<_, i64>(1)?,
                            r.get::<_, i64>(2)?,
                            r.get::<_, i64>(3)?,
                            r.get::<_, i64>(4)?,
                        ))
                    })
                    .map_err(|e| e.to_string())?
                    .collect::<rusqlite::Result<Vec<_>>>()
                    .map_err(|e| e.to_string())?;
                for (class_id, x_min, y_min, x_max, y_max) in rows {
                    // Guard against zero-size images / degenerate boxes.
                    if w > 0 && h > 0 && x_max > x_min && y_max > y_min {
                        content.push_str(&yolo_line(class_id, x_min, y_min, x_max, y_max, w as f64, h as f64));
                        content.push('\n');
                        box_count += 1;
                    }
                }
            }

            let stem = Path::new(file_name)
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or(file_name);
            fs::write(out.join(format!("{stem}.txt")), content).map_err(|e| e.to_string())?;

            done += 1;
            let _ = app.emit("export_progress", ExportProgress { done, total });
        }

        Ok(ExportSummary {
            file_count: total,
            box_count,
        })
    })
}

#[tauri::command]
pub fn delete_image(state: tauri::State<DbState>, file_name: String) -> Result<(), String> {
    with_dataset(&state, |ds| {
        let src = ds.images_dir.join(&file_name);
        let trash_dir = ds.root.join("trash");
        if src.exists() {
            move_to_trash(&trash_dir, &src, &file_name)?;
        }
        // Remove DB rows (cascade handles objects, but be explicit/atomic).
        ds.conn
            .execute_batch("BEGIN;")
            .map_err(|e| e.to_string())?;
        let res = (|| -> Result<(), String> {
            if let Some(id) = image_id(&ds.conn, &file_name).map_err(|e| e.to_string())? {
                ds.conn
                    .execute("DELETE FROM objects WHERE image_id = ?1", params![id])
                    .map_err(|e| e.to_string())?;
                ds.conn
                    .execute("DELETE FROM images WHERE id = ?1", params![id])
                    .map_err(|e| e.to_string())?;
            }
            Ok(())
        })();
        match res {
            Ok(()) => {
                ds.conn.execute_batch("COMMIT;").map_err(|e| e.to_string())?;
                Ok(())
            }
            Err(e) => {
                let _ = ds.conn.execute_batch("ROLLBACK;");
                Err(e)
            }
        }
    })
}
