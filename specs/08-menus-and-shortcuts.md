# 08 — Menus & Shortcuts

## Purpose
Provide application menus and a single, consistent keyboard-shortcut layer that route to store
actions. The **File menu is a native Tauri menu**; the **Image menu is an in-app React UI**.

## Dependencies
- [03-app-shell-and-state.md](./03-app-shell-and-state.md) (store actions).
- [09-save-autosave-and-delete.md](./09-save-autosave-and-delete.md) (save / delete flows).
- [01-project-setup.md](./01-project-setup.md) (dialog plugin, native menu feature).

## Modifier mapping
`mod` = `Cmd` on macOS, `Ctrl` on Windows. Implement one helper to detect the platform
modifier and build accelerators/labels accordingly so labels and key handling stay in sync.

## File menu — native Tauri menu
Built in Rust (or via the JS menu API) as the application/window menu. On macOS this appears in
the system menu bar; on Windows as the window menu.

| Item | Accelerator | Action |
|------|-------------|--------|
| Open dataset | `mod+O` | Open native folder picker (dialog plugin) → `openDataset(dir)`. Before opening, save the previously open dataset's dirty image. |
| Close dataset | — | `closeDataset()` (saves if dirty). |
| Save | `mod+S` | Save the current image if dirty (see [09](./09-save-autosave-and-delete.md)). |

- Native menu clicks emit events the frontend listens for (Tauri menu event → call the matching
  store action). The accelerators are registered on the native menu so the OS handles the keys.

## Image menu — in-app UI
Rendered inside the app (e.g. a small toolbar/menu in the header area, see
[03](./03-app-shell-and-state.md)). Not a native menu.

| Item | Hotkey | Action |
|------|--------|--------|
| Next image | `Space` | `nextImage()` |
| Prev image | `Shift+Space` | `prevImage()` |
| Delete current image | `mod+Delete` | Delete flow (see [09](./09-save-autosave-and-delete.md)): move file to `trash/`, purge DB rows, save immediately, then select the next image. |

- Because this menu is in-app, its hotkeys are handled by the frontend keyboard layer (below),
  not native accelerators.

## Keyboard layer (frontend)
A central key handler (e.g. a top-level `useEffect` listening on `window`) owns all
**in-app** shortcuts. Native File-menu accelerators are owned by the OS menu.

Shortcuts handled in-app:
- Image menu: `Space`, `Shift+Space`, `mod+Delete`.
- Canvas ([06](./06-annotation-canvas.md)): `f`, `x`/`Delete`/`Backspace`, `Esc`.
- Zoom ([07](./07-zoom-and-pan.md)): `mod+=`, `mod+-`, `mod+0`, `mod+wheel`, `shift+wheel`.

Rules:
- Ignore shortcuts when a text input, textarea, or modal dialog is focused (except `Esc` which
  may close dialogs/cancel modes).
- `Space`/`Backspace`/`mod+wheel` etc. must `preventDefault` where the webview would otherwise
  scroll or navigate.
- Disambiguate `Delete`/`Backspace`: when a box is selected they delete the box; `mod+Delete`
  always means delete-image regardless of box selection.
- Disable image-navigation and edit shortcuts when no dataset/image is open.

## Acceptance criteria
- Native File menu appears on both OSes with working `mod+O` / `mod+S`; Close works.
- In-app Image menu items and their hotkeys (`Space`, `Shift+Space`, `mod+Delete`) work.
- All canvas/zoom hotkeys from specs 06/07 fire correctly and are suppressed in text inputs.
- Modifier labels/keys are correct per OS (Cmd vs Ctrl).
