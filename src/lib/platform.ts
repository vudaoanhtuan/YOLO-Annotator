/** Platform modifier abstraction (spec 00/08): Cmd on macOS, Ctrl elsewhere. */
export const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** The display symbol for the platform modifier. */
export const modLabel = isMac ? "⌘" : "Ctrl";

/** True if the event's platform-mod key (Cmd on mac, Ctrl elsewhere) is held. */
export function hasMod(e: KeyboardEvent | WheelEvent | MouseEvent): boolean {
  return isMac ? e.metaKey : e.ctrlKey;
}

/** Format a hotkey hint for tooltips, e.g. "⌘S" / "Ctrl+S". */
export function hotkey(key: string): string {
  return isMac ? `${modLabel}${key}` : `${modLabel}+${key}`;
}
