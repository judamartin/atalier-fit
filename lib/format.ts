const LABELS: Record<string, string> = {
  "image/jpeg": "JPEG",
  "image/webp": "WebP",
  "image/png": "PNG",
};
const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/png": "png",
};

export const typeLabel = (mime: string) => LABELS[mime] ?? "Image";
export const extensionFor = (mime: string) => EXTENSIONS[mime] ?? "img";

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = Math.round(bytes / 1024);
  return kb < 1024 ? `${kb} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const formatSeconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

export function downloadName(createdAt: number, mime: string): string {
  const d = new Date(createdAt);
  const p = (n: number) => String(n).padStart(2, "0");
  const stamp =
    `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}` +
    `-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  return `atelier-fit-${stamp}.${extensionFor(mime)}`;
}

/** "../Pics/blue-denim_jacket.jpg" becomes "Blue denim jacket". */
export function nameFromPath(path: string): string {
  const words = path.replace(/^.*\//, "").replace(/\.[^.]+$/, "").replace(/[-_\s]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
