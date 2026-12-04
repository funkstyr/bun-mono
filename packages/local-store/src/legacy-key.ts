import type { StorageApi } from "@tanstack/db";

// Moves a value saved before the collections existed (one blob under one key)
// into them, once. `migrate` validates the raw text and writes what it keeps;
// the key is removed only after it returns, so a write that throws (storage
// full) leaves the old save in place to try again on the next load.
export function migrateLegacyKey(
  storage: StorageApi,
  key: string,
  migrate: (raw: string) => void,
): void {
  const raw = storage.getItem(key);

  if (raw === null) {
    return;
  }

  migrate(raw);

  storage.removeItem(key);
}
