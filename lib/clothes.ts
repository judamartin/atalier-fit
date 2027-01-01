import { getImageProps, type StaticImageData } from "next/image";
import { nameFromPath } from "./format";

export interface Clothing {
  name: string;
  image: StaticImageData;
}

/** Every photo in Pics/, found at build time. The filename becomes the name visitors see. */
export const CLOTHES: Clothing[] = Object.entries(
  import.meta.glob<StaticImageData>("../Pics/*.{jpg,jpeg,png,webp}", { eager: true, import: "default" }),
).map(([path, image]) => ({ name: nameFromPath(path), image }));

/** Address of a resized copy. Its content type is always right, even if the file's extension is not. */
export function resizedUrl(image: StaticImageData, width: 256 | 1920): string {
  // Only the address is used: the inline style that next/image adds is blocked by the CSP.
  return getImageProps({ src: image, alt: "", width, unoptimized: false }).props.src.replace(/([?&]w=)\d+/, `$1${width}`);
}

export async function fetchClothing({ name, image }: Clothing): Promise<File> {
  const res = await fetch(resizedUrl(image, 1920)).catch(() => null);
  if (!res?.ok) throw new Error("This photo could not be loaded. Try again.");
  const blob = await res.blob();
  return new File([blob], name, { type: blob.type });
}
