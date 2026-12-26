import { downloadName } from "./format";
import type { Look } from "./types";

export function downloadLook(look: Look) {
  const url = URL.createObjectURL(look.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = downloadName(look.createdAt, look.mime);
  link.click();
  // Give the browser time to start reading the blob before freeing it.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
