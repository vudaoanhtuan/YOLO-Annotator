import { invoke } from "@tauri-apps/api/core";
import type { BoxInput, DatasetInfo, ExportSummary, PersistedBox } from "./types";

/** Typed wrappers around the Rust Tauri commands (spec 02). */

export function openDataset(datasetDir: string): Promise<DatasetInfo> {
  return invoke("open_dataset", { datasetDir });
}

export function closeDataset(): Promise<void> {
  return invoke("close_dataset");
}

export function ensureImageRecord(
  fileName: string,
  width: number,
  height: number,
): Promise<number> {
  return invoke("ensure_image_record", { fileName, width, height });
}

export function getObjects(fileName: string): Promise<PersistedBox[]> {
  return invoke("get_objects", { fileName });
}

export function saveObjects(
  fileName: string,
  boxes: BoxInput[],
  width?: number,
  height?: number,
): Promise<PersistedBox[]> {
  return invoke("save_objects", { fileName, boxes, width, height });
}

export function deleteImage(fileName: string): Promise<void> {
  return invoke("delete_image", { fileName });
}

export function exportYolo(outputDir: string): Promise<ExportSummary> {
  return invoke("export_yolo", { outputDir });
}
