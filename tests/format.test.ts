import { expect, test } from "vitest";
import { nameFromPath, downloadName, formatBytes, formatSeconds, typeLabel } from "@/lib/format";

test("formats sizes", () => {
  expect(formatBytes(500)).toBe("500 B");
  expect(formatBytes(840 * 1024)).toBe("840 KB");
  expect(formatBytes(1024 * 1024 - 1)).toBe("1.0 MB");
  expect(formatBytes(1.2 * 1024 * 1024)).toBe("1.2 MB");
});

test("formats type and duration", () => {
  expect(typeLabel("image/webp")).toBe("WebP");
  expect(formatSeconds(11_240)).toBe("11.2s");
});

test("download name follows the MIME type", () => {
  const at = new Date(2026, 0, 2, 3, 4, 5).getTime();
  expect(downloadName(at, "image/jpeg")).toBe("atelier-fit-20260102-030405.jpg");
  expect(downloadName(at, "image/png")).toMatch(/\.png$/);
  expect(downloadName(at, "image/webp")).toMatch(/\.webp$/);
});

test("names clothing after its file", () => {
  expect(nameFromPath("../Pics/blue-denim_jacket.v2.jpg")).toBe("Blue denim jacket.v2");
  expect(nameFromPath("../Pics/Jacket.jpg")).toBe("Jacket");
});
