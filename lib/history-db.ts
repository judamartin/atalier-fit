import { HISTORY_LIMIT } from "./constants";
import type { Look } from "./types";

/** One database per account, so people sharing a browser do not see each other's photos. */
const dbName = (userId: string) => `atelier-fit-${userId}`;
const STORE = "looks";

function openDb(userId: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName(userId), 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: "id" }).createIndex("createdAt", "createdAt");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Looks from before accounts existed. They could be anyone's, so they are removed and not shown. */
export function deleteLegacyLooks(): void {
  try {
    indexedDB.deleteDatabase("atelier-fit");
  } catch {
    // Storage is blocked in this browser, so there is nothing to remove.
  }
}

async function write(userId: string, run: (store: IDBObjectStore) => void): Promise<void> {
  const db = await openDb(userId);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
      run(tx.objectStore(STORE));
    });
  } finally {
    db.close();
  }
}

/** Newest first. */
export async function listLooks(userId: string): Promise<Look[]> {
  const db = await openDb(userId);
  try {
    return await new Promise<Look[]>((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).index("createdAt").getAll();
      req.onsuccess = () => resolve((req.result as Look[]).reverse());
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

/** Adds a look and drops the oldest entries beyond the cap, in one transaction. */
export function saveLook(userId: string, look: Look): Promise<void> {
  return write(userId, (store) => {
    store.put(look);
    const keys = store.index("createdAt").getAllKeys();
    keys.onsuccess = () => {
      for (const key of keys.result.slice(0, -HISTORY_LIMIT)) store.delete(key);
    };
  });
}

export const deleteLook = (userId: string, id: string) => write(userId, (store) => void store.delete(id));
export const clearLooks = (userId: string) => write(userId, (store) => void store.clear());
