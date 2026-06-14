# 01 — Project Setup

## Purpose
Scaffold the Tauri + React + TypeScript application with all required dependencies, Tailwind
(light theme), and cross-platform build config, so the rest of the specs have a working shell.

## Dependencies
None. This is the first unit of work.

## Scope
- Initialize a **Tauri v2** project with a **React + TypeScript + Vite** frontend.
- Configure the Rust backend crate (`src-tauri/`) and a single Tauri window.
- Install and wire frontend + Rust dependencies.
- Set up Tailwind with a light theme and base styles.
- Provide dev and build scripts that work on macOS and Windows.

## Requirements

### Project structure (target)
```
yolo-annotator/
├── src/                     # React frontend
│   ├── main.tsx
│   ├── App.tsx
│   ├── store/               # Zustand (see spec 03)
│   ├── components/          # UI components (specs 04–08)
│   └── lib/                 # tauri command wrappers, helpers
├── src-tauri/
│   ├── src/
│   │   ├── main.rs
│   │   ├── lib.rs
│   │   └── db.rs            # rusqlite module (see spec 02)
│   ├── Cargo.toml
│   └── tauri.conf.json
├── index.html
├── package.json
├── tailwind.config.js
└── tsconfig.json
```

### Frontend dependencies
- `react`, `react-dom`
- `@tauri-apps/api` (invoke, event, dialog/menu plugins as needed)
- `zustand`
- `tailwindcss`, `postcss`, `autoprefixer`
- `react-resizable-panels`
- `@tanstack/react-virtual`

### Tauri plugins
- `@tauri-apps/plugin-dialog` (native open-folder dialog for "Open dataset").
- File-system access is handled by custom Rust commands (spec 02), not the FS plugin, to keep
  scan/init logic in Rust. Configure Tauri's asset protocol / `convertFileSrc` so the webview
  can render image files from arbitrary dataset paths (see [05](./05-image-sidebar.md),
  [06](./06-annotation-canvas.md)). Scope the asset protocol to allow reading the opened
  dataset directory.
  - Implementation: enable `app.security.assetProtocol` in `tauri.conf.json` (with a broad
    static scope for common roots) **and** call `app.asset_protocol_scope().allow_directory(...)`
    on the dataset's `images/` dir at runtime in `open_dataset`, so arbitrary dataset locations
    work. Add the `protocol-asset` feature to the `tauri` crate.
  - Tauri v2 requires a **capabilities** file (`src-tauri/capabilities/default.json`) granting
    the window its permissions (`core:default`, `core:event`, `core:menu`, `dialog:default`, …).

### Rust dependencies (`src-tauri/Cargo.toml`)
- `tauri` (v2) with the `macos-private-api` and menu features as needed.
- `rusqlite` (with `bundled` feature so SQLite ships with the app — no system dependency on
  Windows/macOS).
- `serde`, `serde_json` for command (de)serialization.

### Tailwind / theme
- Configure `tailwind.config.js` to scan `index.html` and `src/**/*.{ts,tsx}`.
- Light theme only: white/neutral backgrounds, dark text. Do **not** add dark-mode variants.
- Base global CSS: reset, font stack, `100vh` app root, no page scroll (the app manages its
  own scroll regions).

### Window config (`tauri.conf.json`)
- Single resizable window, sensible min size (e.g. 1024×640), light title bar.
- App identifier, product name "YOLO Annotator".
- Bundle targets for macOS (`.dmg`/`.app`) and Windows (`.msi`/`.exe`).

### Scripts (`package.json`)
- `dev` → `tauri dev`
- `build` → `tauri build`
- Type-check / lint script optional but recommended.

## Acceptance criteria
- `npm install` then `npm run dev` launches an empty window on macOS.
- `npm run build` produces installers for the host OS (verify macOS; Windows build documented).
- Tailwind classes render; a placeholder light-theme `App.tsx` shell is visible.
- Rust compiles with `rusqlite` bundled (no external SQLite needed).
