// PROTOTYPE — throwaway. Delete this whole directory when the question is answered.
//
// TanStack DB's localStorage collection wants a `window.localStorage`-shaped object.
// Node/Bun has no `window`, so this shim implements the tiny `StorageApi`
// (getItem / setItem / removeItem) backed by a JSON file. That gives us REAL
// persistence across runs of the CLI — quit, restart, your sets are still there —
// which is the whole point we're checking.
//
// The `storage` + `storageEventApi` config fields are exactly the seam that would,
// in a real app, let you swap localStorage for IndexedDB, a WebSocket bus, etc.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// PROTOTYPE — wipe me. One JSON file holds every collection's storageKey.
const STORE_FILE = join(import.meta.dir, ".store.json");

function readFile(): Record<string, string> {
  if (!existsSync(STORE_FILE)) return {};
  try {
    return JSON.parse(readFileSync(STORE_FILE, "utf8")) as Record<string, string>;
  } catch {
    return {};
  }
}

function writeFile(data: Record<string, string>): void {
  writeFileSync(STORE_FILE, JSON.stringify(data, null, 2));
}

// A `Pick<Storage, "getItem" | "setItem" | "removeItem">` backed by the JSON file.
export const fileStorage = {
  getItem(key: string): string | null {
    return readFile()[key] ?? null;
  },
  setItem(key: string, value: string): void {
    const data = readFile();
    data[key] = value;
    writeFile(data);
  },
  removeItem(key: string): void {
    const data = readFile();
    delete data[key];
    writeFile(data);
  },
};

// Cross-tab sync uses `storage` events. There's only one process here, so this is a
// no-op. In a browser this is `window`; the point is that it's pluggable.
export const noopEventApi = {
  addEventListener(): void {},
  removeEventListener(): void {},
};

export const STORE_FILE_PATH = STORE_FILE;
