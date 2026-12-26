import { MAX_UPLOAD_BYTES } from "./constants";

export interface ImageEncoder {
  encode(maxEdge: number, quality: number): Promise<Blob>;
  close(): void;
}
export type OpenImage = (file: File) => Promise<ImageEncoder>;

const EDGES = [2560, 2048, 1600, 1280, 1024];
const QUALITIES = [0.9, 0.8, 0.7];

/** Byte budget per file. A small file keeps its own size and the other gets the rest. */
export function splitBudget(a: number, b: number, limit: number): [number, number] {
  const half = Math.floor(limit / 2);
  if (a + b <= limit) return [a, b];
  if (a <= half) return [a, limit - a];
  if (b <= half) return [limit - b, b];
  return [half, half];
}

async function fitFile(file: File, budget: number, open: OpenImage): Promise<File> {
  if (file.size <= budget) return file;
  const image = await open(file);
  try {
    for (const edge of EDGES) {
      for (const quality of QUALITIES) {
        const blob = await image.encode(edge, quality);
        if (blob.size <= budget) {
          const name = file.name.replace(/\.[^.]*$/, "") || "image";
          return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
        }
      }
    }
  } finally {
    image.close();
  }
  throw new Error("These images are too large to send together. Try smaller ones.");
}

/** Originals pass through untouched when they already fit together. */
export async function fitPair(
  person: File,
  garment: File,
  open: OpenImage,
  limit = MAX_UPLOAD_BYTES,
): Promise<{ person: File; garment: File; optimised: boolean }> {
  const [a, b] = splitBudget(person.size, garment.size, limit);
  const fittedPerson = await fitFile(person, a, open);
  const fittedGarment = await fitFile(garment, b, open);
  return {
    person: fittedPerson,
    garment: fittedGarment,
    optimised: fittedPerson !== person || fittedGarment !== garment,
  };
}
