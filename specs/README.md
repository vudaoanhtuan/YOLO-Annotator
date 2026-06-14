# YOLO Object-Detection Annotator — Specifications

A desktop tool to annotate images with object bounding boxes (multi-class via an optional
`classes.txt`) for training a YOLO object-detection model. Built with Tauri + React +
TypeScript + Zustand + Tailwind.

## Specs index

| # | Spec | Scope |
|---|------|-------|
| 00 | [Overview](./00-overview.md) | Product, glossary, dataset layout, hotkeys, conventions |
| 01 | [Project Setup](./01-project-setup.md) | Scaffolding, dependencies, build config |
| 02 | [Data Model & DB](./02-data-model-and-db.md) | SQLite schema, Rust `rusqlite` commands |
| 03 | [App Shell & State](./03-app-shell-and-state.md) | Layout, Zustand store, actions |
| 04 | [Status Bar](./04-status-bar.md) | Dataset name, counts, save status |
| 05 | [Image Sidebar](./05-image-sidebar.md) | Virtual list, view status dots |
| 06 | [Annotation Canvas](./06-annotation-canvas.md) | Draw / select / move / resize / delete boxes |
| 07 | [Zoom & Pan](./07-zoom-and-pan.md) | Zoom, pan, scroll behavior |
| 08 | [Menus & Shortcuts](./08-menus-and-shortcuts.md) | Native File menu, in-app Image menu, hotkeys |
| 09 | [Save, Autosave & Delete](./09-save-autosave-and-delete.md) | Dirty-tracked saving, image deletion |
| 10 | [Export to YOLO](./10-export-yolo.md) | Export annotations to YOLO `.txt` files |

## Recommended build order

1. **01 Project Setup** — get an empty app booting.
2. **02 Data Model & DB** — Rust commands + schema (frontend can stub UI against these).
3. **03 App Shell & State** — layout + store the rest of the UI plugs into.
4. **04 Status Bar** and **05 Image Sidebar** — depend on 02 + 03.
5. **06 Annotation Canvas** — core editing; depends on 03.
6. **07 Zoom & Pan** — layers onto 06.
7. **08 Menus & Shortcuts** — wires actions defined in 03/06/09.
8. **09 Save, Autosave & Delete** — persistence flows; depends on 02 + 03.
9. **10 Export to YOLO** — converts saved annotations to YOLO `.txt`; depends on 02 + 03 + 08.

Each spec lists its own dependencies and acceptance criteria. Read [00-overview.md](./00-overview.md) first.
