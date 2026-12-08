/** Tiny IndexedDB helper (no dependency). Stores: kv (key -> value), outbox (queued edits), responses (API GET snapshots). */
const DB_NAME = "blue-ridge-readiness";
const DB_VERSION = 1;
let dbPromise: Promise<IDBDatabase> | null = null;

export function idbAvailable() {
  return typeof indexedDB !== "undefined";
}

function open(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
        if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "id" });
        if (!db.objectStoreNames.contains("responses")) db.createObjectStore("responses");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error("IndexedDB blocked"));
    });
    dbPromise.catch(() => { dbPromise = null; });
  }
  return dbPromise;
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const s = t.objectStore(store);
        const req = fn(s);
        let result: T;
        if (req) req.onsuccess = () => { result = req.result; };
        t.oncomplete = () => resolve(result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      }),
  );
}

export const kvGet = <T>(key: string) => tx<T | undefined>("kv", "readonly", (s) => s.get(key) as IDBRequest<T | undefined>);
export const kvSet = (key: string, value: unknown) => tx<IDBValidKey>("kv", "readwrite", (s) => s.put(value, key));
export const kvDel = (key: string) => tx<undefined>("kv", "readwrite", (s) => s.delete(key) as IDBRequest<undefined>);

export const respGet = <T>(key: string) => tx<T | undefined>("responses", "readonly", (s) => s.get(key) as IDBRequest<T | undefined>);
export const respSet = (key: string, value: unknown) => tx<IDBValidKey>("responses", "readwrite", (s) => s.put(value, key));

export const outboxAll = <T>() => tx<T[]>("outbox", "readonly", (s) => s.getAll() as IDBRequest<T[]>);
export const outboxPut = (value: unknown) => tx<IDBValidKey>("outbox", "readwrite", (s) => s.put(value));
export const outboxDel = (id: string) => tx<undefined>("outbox", "readwrite", (s) => s.delete(id) as IDBRequest<undefined>);
