import { useEffect } from "react";
import { useAppStore } from "../store/useAppStore";

/** Single 5s interval that saves the current image when dirty (spec 09). */
export function useAutosave() {
  useEffect(() => {
    const id = setInterval(() => {
      const store = useAppStore.getState();
      if (store.dirty) void store.saveCurrent();
    }, 5000);
    return () => clearInterval(id);
  }, []);
}
