import { expect, test, vi } from "vitest";
import { fitPair, splitBudget, type OpenImage } from "@/lib/fit-upload";

const file = (size: number, name = "a.png") => new File([new Uint8Array(size)], name, { type: "image/png" });

/** Encoded size shrinks with edge and quality. */
const opener = (scale: number) => {
  const close = vi.fn();
  const open: OpenImage = async () => ({
    encode: async (edge, q) => new Blob([new Uint8Array(Math.round(edge * q * scale))]),
    close,
  });
  return { open, close };
};

test("budget never exceeds the limit", () => {
  expect(splitBudget(10, 20, 100)).toEqual([10, 20]);
  expect(splitBudget(10, 200, 100)).toEqual([10, 90]);
  expect(splitBudget(200, 10, 100)).toEqual([90, 10]);
  expect(splitBudget(200, 200, 100)).toEqual([50, 50]);
});

test("originals pass through when they fit", async () => {
  const [a, b] = [file(400), file(500)];
  const open = vi.fn();
  const out = await fitPair(a, b, open, 1000);
  expect(out).toEqual({ person: a, garment: b, optimised: false });
  expect(out.person).toBe(a);
  expect(open).not.toHaveBeenCalled();
});

test("only the large file is re-encoded", async () => {
  const [a, b] = [file(100), file(9000, "coat.v2.png")];
  const { open, close } = opener(0.5);
  const out = await fitPair(a, b, open, 1000);
  expect(out.person).toBe(a);
  expect(out.garment.name).toBe("coat.v2.jpg");
  expect(out.garment.type).toBe("image/jpeg");
  expect(out.person.size + out.garment.size).toBeLessThanOrEqual(1000);
  expect(out.optimised).toBe(true);
  expect(close).toHaveBeenCalledOnce();
});

test("fails clearly, and frees the bitmap, when nothing fits", async () => {
  const { open, close } = opener(100);
  await expect(fitPair(file(9000), file(9000), open, 1000)).rejects.toThrow(/too large/);
  expect(close).toHaveBeenCalledOnce();
});
