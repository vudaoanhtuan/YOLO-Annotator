import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { useAppStore } from "../store/useAppStore";

/** Open the native folder picker, then open the chosen dataset. */
export async function pickAndOpenDataset() {
  const dir = await open({ directory: true, multiple: false, title: "Open dataset" });
  if (typeof dir === "string") {
    await useAppStore.getState().openDataset(dir);
  }
}

/** Wire native File-menu events (spec 08) to store actions. */
export function useMenuEvents() {
  useEffect(() => {
    const unlisten = listen<string>("menu", async (event) => {
      const store = useAppStore.getState();
      switch (event.payload) {
        case "open_dataset":
          await pickAndOpenDataset();
          break;
        case "close_dataset":
          await store.closeDataset();
          break;
        case "save":
          await store.saveCurrent();
          break;
        case "next_image":
          store.nextImage();
          break;
        case "prev_image":
          store.prevImage();
          break;
        case "delete_image":
          await store.deleteCurrentImage();
          break;
        case "export_yolo":
          await store.openExportDialog();
          break;
      }
    });
    return () => {
      void unlisten.then((f) => f());
    };
  }, []);
}
