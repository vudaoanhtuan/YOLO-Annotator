# 08 — Menus & Shortcuts

## Purpose
Provide application menus and a single, consistent keyboard-shortcut layer that route to store
actions. **Both the File menu and the Image menu are native Tauri menus** built in Rust; their
accelerators are registered on the native menu so the OS handles those keys.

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

## Image menu — native Tauri menu
Built in Rust as a second application submenu (alongside File). Appears in the system menu bar
on macOS and the window menu on Windows.

| Item | Accelerator | Action |
|------|-------------|--------|
| Next image | `Space` | `nextImage()` |
| Previous image | `Shift+Space` | `prevImage()` |
| Delete current image | `mod+Backspace` | Delete flow (see [09](./09-save-autosave-and-delete.md)): move file to `trash/`, purge DB rows, save immediately, then select the next image. |

- Like the File menu, clicks/accelerators emit native menu events the frontend listens for
  (Tauri menu event → matching store action). The accelerators (`Space`, `Shift+Space`,
  `CmdOrCtrl+Backspace`) are registered on the native menu items, so the **OS owns these keys** —
  they are **not** handled by the frontend keyboard layer.
- Items are always enabled; the underlying store actions are safe no-ops when no dataset/image
  is open (`nextImage`/`prevImage` clamp on an empty list; `deleteCurrentImage` returns early).

## Keyboard layer (frontend)
A central key handler (e.g. a top-level `useEffect` listening on `window`) owns the **in-app**
shortcuts. Native menu accelerators (File **and** Image menus) are owned by the OS menu and are
**not** handled here.

Shortcuts handled in-app:
- Canvas ([06](./06-annotation-canvas.md)): `f`, `x`/`Delete`/`Backspace`, `Esc`,
  `w`/`a`/`s`/`d` (nudge selected box 1px; `Shift+WASD` nudges 4px).
- Image navigation: `q` (`prevImage()`), `e` (`nextImage()`) — in-app duplicates of the
  Image menu's `Shift+Space` / `Space` accelerators (the menu accelerators stay native).
- Zoom ([07](./07-zoom-and-pan.md)): `mod+=`, `mod+-`, `mod+0`, `mod+wheel`, `shift+wheel`.

Owned by native menu accelerators (not in-app): `mod+O`, `mod+S` (File); `Space`,
`Shift+Space`, `mod+Delete` (Image).

Rules:
- Ignore shortcuts when a text input, textarea, or modal dialog is focused (except `Esc` which
  may close dialogs/cancel modes).
- `Backspace`/`mod+wheel` etc. must `preventDefault` where the webview would otherwise scroll or
  navigate.
- Disambiguate box-delete: when a box is selected, `Delete`/`Backspace`/`x` delete the box. The
  Image menu's `mod+Delete` always means delete-image regardless of box selection (it is a
  distinct native accelerator, so there is no collision).
- Disable edit shortcuts (`f`, box-delete) when no image is open. Image-menu items remain
  enabled but their store actions no-op when no dataset/image is open.

## Acceptance criteria
- Native File menu appears on both OSes with working `mod+O` / `mod+S`; Close works.
- Native Image menu appears alongside File, and its items + accelerators (`Space`,
  `Shift+Space`, `mod+Delete`) work via both click and keystroke.
- All canvas/zoom hotkeys from specs 06/07 fire correctly and are suppressed in text inputs.
- Modifier labels/keys are correct per OS (Cmd vs Ctrl).
