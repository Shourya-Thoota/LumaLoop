/** Saved video files. A visitor's video stays in this browser; it is never uploaded. */

const DB_NAME = 'lumaloop-media';
const VIDEO_STORE = 'videos';
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(VIDEO_STORE)) request.result.createObjectStore(VIDEO_STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

type StoredVideo = { blob?: unknown; data?: unknown; type?: unknown; savedAt?: unknown };

export async function storeVideoBlob(key: string, blob: Blob): Promise<boolean> {
  const db = await openMediaDb();
  if (!db) return false;
  let data: ArrayBuffer;
  try {
    data = await blob.arrayBuffer();
  } catch {
    return false;
  }
  return new Promise((resolve) => {
    try {
      // Store bytes as an ArrayBuffer: some WebKit builds cannot put Blob objects into IndexedDB.
      const tx = db.transaction(VIDEO_STORE, 'readwrite');
      tx.objectStore(VIDEO_STORE).put({ data, type: blob.type || 'video/mp4', savedAt: Date.now() }, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function readVideoBlob(key: string): Promise<Blob | null> {
  const db = await openMediaDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const request = db.transaction(VIDEO_STORE, 'readonly').objectStore(VIDEO_STORE).get(key);
      request.onsuccess = () => {
        const value = request.result as StoredVideo | undefined;
        if (value && value.blob instanceof Blob) {
          resolve(value.blob);
          return;
        }
        if (value && value.data instanceof ArrayBuffer) {
          resolve(new Blob([value.data], { type: typeof value.type === 'string' && value.type ? value.type : 'video/mp4' }));
          return;
        }
        resolve(null);
      };
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function listVideoKeys(): Promise<string[]> {
  const db = await openMediaDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const request = db.transaction(VIDEO_STORE, 'readonly').objectStore(VIDEO_STORE).getAllKeys();
      request.onsuccess = () => resolve(request.result.filter((value): value is string => typeof value === 'string'));
      request.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function deleteVideoBlob(key: string): Promise<void> {
  const db = await openMediaDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(VIDEO_STORE, 'readwrite');
      tx.objectStore(VIDEO_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

/** Remove saved files for wallpapers that are no longer in the log. */
export async function deleteVideoBlobsExcept(keep: Set<string>): Promise<void> {
  const keys = await listVideoKeys();
  await Promise.all(keys.filter((key) => !keep.has(key)).map((key) => deleteVideoBlob(key)));
}
