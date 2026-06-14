import { convertFileSrc } from "@tauri-apps/api/core";

/** Build the asset-protocol URL for an image inside the dataset's images/ dir. */
export function imageUrl(datasetDir: string, fileName: string): string {
  // Use forward slashes; convertFileSrc handles OS-specific encoding.
  const path = `${datasetDir}/images/${fileName}`;
  return convertFileSrc(path);
}

/** Decode an image URL to obtain its natural pixel dimensions. */
export function loadImageSize(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}
