export type Slot = "person" | "garment";

export interface StagedImage {
  file: File;
  width: number;
  height: number;
}

export interface Look {
  id: string;
  blob: Blob;
  mime: string;
  createdAt: number;
  durationMs: number;
  /** True when the inputs were re-encoded to fit the upload limit. */
  optimised: boolean;
  /** Full originals for a fresh look; compact thumbnails once reloaded from history. */
  person: Blob;
  garment: Blob;
}

/** The signed-in person. */
export interface Viewer {
  id: string;
  name: string;
}
