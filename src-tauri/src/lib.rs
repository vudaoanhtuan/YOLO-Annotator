mod db;

use tauri::menu::{MenuBuilder, MenuItemBuilder, SubmenuBuilder};
use tauri::{Emitter, Manager};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(db::DbState::default())
        .setup(|app| {
            // Open at the current screen size: maximize the window to fill the
            // monitor's available work area (respects the menu bar / dock).
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.maximize();
            }

            // Native File menu (spec 08). Items emit `menu` events the frontend listens for.
            let open = MenuItemBuilder::with_id("open_dataset", "Open dataset…")
                .accelerator("CmdOrCtrl+O")
                .build(app)?;
            let close = MenuItemBuilder::with_id("close_dataset", "Close dataset").build(app)?;
            let save = MenuItemBuilder::with_id("save", "Save")
                .accelerator("CmdOrCtrl+S")
                .build(app)?;

            let file_menu = SubmenuBuilder::new(app, "File")
                .item(&open)
                .item(&close)
                .separator()
                .item(&save)
                .build()?;

            // Native Image menu (spec 08). Accelerators are owned by the OS.
            let next = MenuItemBuilder::with_id("next_image", "Next image")
                .accelerator("Space")
                .build(app)?;
            let prev = MenuItemBuilder::with_id("prev_image", "Previous image")
                .accelerator("Shift+Space")
                .build(app)?;
            let delete = MenuItemBuilder::with_id("delete_image", "Delete current image")
                .accelerator("CmdOrCtrl+Backspace")
                .build(app)?;

            let image_menu = SubmenuBuilder::new(app, "Image")
                .item(&next)
                .item(&prev)
                .separator()
                .item(&delete)
                .build()?;

            // Native Export menu (spec 10).
            let export_yolo = MenuItemBuilder::with_id("export_yolo", "Export to YOLO").build(app)?;
            let export_menu = SubmenuBuilder::new(app, "Export").item(&export_yolo).build()?;

            // On macOS keep a default app submenu so the menu bar is well-formed.
            let menu = if cfg!(target_os = "macos") {
                let app_menu = SubmenuBuilder::new(app, "YOLO Annotator")
                    .about(None)
                    .separator()
                    .services()
                    .separator()
                    .hide()
                    .hide_others()
                    .show_all()
                    .separator()
                    .quit()
                    .build()?;
                MenuBuilder::new(app)
                    .item(&app_menu)
                    .item(&file_menu)
                    .item(&image_menu)
                    .item(&export_menu)
                    .build()?
            } else {
                MenuBuilder::new(app)
                    .item(&file_menu)
                    .item(&image_menu)
                    .item(&export_menu)
                    .build()?
            };

            app.set_menu(menu)?;
            Ok(())
        })
        .on_menu_event(|app, event| {
            // Forward native menu clicks to the frontend.
            let _ = app.emit("menu", event.id().0.as_str());
        })
        .invoke_handler(tauri::generate_handler![
            db::open_dataset,
            db::close_dataset,
            db::ensure_image_record,
            db::get_objects,
            db::save_objects,
            db::delete_image,
            db::export_yolo,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
