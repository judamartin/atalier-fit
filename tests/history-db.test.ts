import { afterEach, expect, test, vi } from "vitest";
import { deleteLegacyLooks } from "@/lib/history-db";

afterEach(() => vi.unstubAllGlobals());

test("removes only the storage from before accounts, and tolerates blocked storage", () => {
  const deleteDatabase = vi.fn();
  vi.stubGlobal("indexedDB", { deleteDatabase });
  deleteLegacyLooks();
  expect(deleteDatabase.mock.calls).toEqual([["atelier-fit"]]);
  vi.stubGlobal("indexedDB", undefined);
  expect(deleteLegacyLooks).not.toThrow();
});
