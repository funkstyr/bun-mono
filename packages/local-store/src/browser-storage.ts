import type { StorageApi } from "@tanstack/db";

export type { StorageApi } from "@tanstack/db";

let memory: StorageApi | null = null;

// window.localStorage when the page can use it. On the server, or where the
// browser refuses storage (blocked cookies), one in-memory stand-in: nothing
// persists, but nothing throws either.
export function browserStorage(): StorageApi {
  try {
    // The DOM types say a window always has localStorage; some embedded
    // browsers leave it undefined.
    // oxlint-disable-next-line typescript/no-unnecessary-condition -- runtime guard the DOM types don't model
    if (typeof window !== "undefined" && window.localStorage !== undefined) {
      return window.localStorage;
    }
  } catch {
    // Reading window.localStorage throws a SecurityError when storage is blocked.
  }

  memory ??= memoryStorage();

  return memory;
}

// Makes a value (a store of collections) once per Storage object and returns
// that same value on every later call. A page has one localStorage, so this is
// a lazy singleton there; a test that swaps in a fresh localStorage gets a fresh store.
export function perStorage<T>(create: (storage: StorageApi) => T): () => T {
  const made = new WeakMap<StorageApi, T>();

  return () => {
    const storage = browserStorage();
    const existing = made.get(storage);

    if (existing !== undefined) {
      return existing;
    }

    const value = create(storage);

    made.set(storage, value);

    return value;
  };
}

export function memoryStorage(): StorageApi {
  const items = new Map<string, string>();

  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
    removeItem: (key) => {
      items.delete(key);
    },
  };
}
