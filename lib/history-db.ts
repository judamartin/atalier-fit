import { HISTORY_LIMIT } from "./constants";
import type { Look } from "./types";

const DB_NAME = "atelier-fit";
const STORE = "looks";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: "id" }).createIndex("createdAt", "createdAt");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function write(run: (store: IDBObjectStore) => void): Promise<void> {
  const db = await openDb();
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
export async function listLooks(): Promise<Look[]> {
  const db = await openDb();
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
export function saveLook(look: Look): Promise<void> {
  return write((store) => {
    store.put(look);
    const keys = store.index("createdAt").getAllKeys();
    keys.onsuccess = () => {
      for (const key of keys.result.slice(0, -HISTORY_LIMIT)) store.delete(key);
    };
  });
}

export const deleteLook = (id: string) => write((store) => void store.delete(id));
export const clearLooks = () => write((store) => void store.clear());
