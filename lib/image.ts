import { ACCEPTED_TYPES, MAX_FILE_BYTES, THUMB_EDGE, isAcceptedType } from "./constants";
import type { OpenImage } from "./fit-upload";
import type { StagedImage } from "./types";

async function decode(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob);
  } catch {
    throw new Error("This file could not be read as an image. Try another one.");
  }
}

function drawJpeg(bitmap: ImageBitmap, edge: number, quality: number): Promise<Blob> {
  const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("This browser could not process the image."));
  // JPEG has no alpha channel, so transparent areas become white rather than black.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("This browser could not process the image."))),
      "image/jpeg",
      quality,
    ),
  );
}

export async function stageFile(file: File): Promise<StagedImage> {
  if (!isAcceptedType(file.type)) throw new Error("Use a JPEG, PNG or WebP image.");
  if (file.size > MAX_FILE_BYTES) throw new Error("This image is over 15 MB. Choose a smaller one.");
  return { file, ...(await imageSize(file)) };
}

export async function imageSize(blob: Blob): Promise<{ width: number; height: number }> {
  const bitmap = await decode(blob);
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  return size;
}

export async function makeThumbnail(blob: Blob): Promise<Blob> {
  const bitmap = await decode(blob);
  try {
    return await drawJpeg(bitmap, THUMB_EDGE, 0.85);
  } finally {
    bitmap.close();
  }
}

export const openImage: OpenImage = async (file) => {
  const bitmap = await decode(file);
  return {
    encode: (edge, quality) => drawJpeg(bitmap, edge, quality),
    close: () => bitmap.close(),
  };
};

export function firstImageFile(files: Iterable<File>): File | undefined {
  const list = [...files];
  return list.find((f) => (ACCEPTED_TYPES as readonly string[]).includes(f.type)) ?? list[0];
}
