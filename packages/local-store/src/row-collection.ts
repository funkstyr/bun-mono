import { createCollection, localStorageCollectionOptions } from "@tanstack/db";
import type { Collection, LocalStorageCollectionUtils, StorageApi } from "@tanstack/db";
import { type } from "arktype";
import type { Type } from "arktype";

import { browserStorage } from "./browser-storage";

export type RowCollection<TRow extends object, TKey extends string> = Collection<
  TRow,
  TKey,
  LocalStorageCollectionUtils,
  never,
  TRow
>;

export type RowCollectionOptions<TRow extends object> = {
  storageKey: string;
  // Defaults to browserStorage().
  storage?: StorageApi;
  // Every stored row is checked against it on load; rows that fail are dropped.
  // Without one, only the stored structure is checked.
  schema?: Type<TRow>;
};

// A localStorage-backed TanStack DB collection of rows keyed by `id`, loaded
// synchronously. The stored text is checked before the collection reads it:
// text that isn't the collection's format is cleared, and rows that fail the
// schema are dropped, so a hand edit or an old shape loads as "missing" rather
// than putting the collection in an error state.
export function createRowCollection<TRow extends { id: TKey }, TKey extends string>(
  options: RowCollectionOptions<TRow>,
): RowCollection<TRow, TKey> {
  const storage = options.storage ?? browserStorage();
  const schema = options.schema;

  keepValidRows(storage, options.storageKey, (row) => schema === undefined || schema.allows(row));

  return createCollection(
    localStorageCollectionOptions<TRow, TKey>({
      storageKey: options.storageKey,
      storage,
      getKey: (row) => row.id,
      startSync: true,
    }),
  );
}

// The format TanStack DB stores: { "s:<id>": { versionKey, data: row }, … }.
const storedText = type("string.json.parse").to({ "[string]": "unknown" });

const storedEntry = type({ versionKey: "string", data: { id: "string" } });

type StoredRow = typeof storedEntry.infer.data;

// Rewrites the stored text to hold only rows the collection can load and the
// caller accepts. TanStack DB rejects the whole key otherwise. Keys are written
// as `s:<id>`; a bare id is TanStack DB's older form, which it still reads.
function keepValidRows(
  storage: StorageApi,
  storageKey: string,
  isRow: (row: StoredRow) => boolean,
): void {
  const raw = storage.getItem(storageKey);

  if (raw === null) {
    return;
  }

  const entries = storedText(raw);

  if (entries instanceof type.errors) {
    storage.removeItem(storageKey);

    return;
  }

  const all = Object.entries(entries);

  const valid = all.filter(([key, value]) => {
    const entry = storedEntry(value);

    if (entry instanceof type.errors) {
      return false;
    }

    return (key === `s:${entry.data.id}` || key === entry.data.id) && isRow(entry.data);
  });

  if (valid.length !== all.length) {
    storage.setItem(storageKey, JSON.stringify(Object.fromEntries(valid)));
  }
}

// Makes the collection hold exactly `rows`: rows it lacks are deleted.
export function replaceRows<TRow extends { id: TKey }, TKey extends string>(
  collection: RowCollection<TRow, TKey>,
  rows: ReadonlyArray<TRow>,
): void {
  const keep = new Set(rows.map((row) => row.id));

  for (const row of collection.toArray) {
    if (!keep.has(row.id)) {
      collection.delete(row.id);
    }
  }

  for (const row of rows) {
    upsert(collection, row);
  }
}

export function remove<TRow extends object, TKey extends string>(
  collection: RowCollection<TRow, TKey>,
  key: TKey,
): void {
  if (collection.has(key)) {
    collection.delete(key);
  }
}

export function upsert<TRow extends { id: TKey }, TKey extends string>(
  collection: RowCollection<TRow, TKey>,
  row: TRow,
): void {
  if (collection.has(row.id)) {
    collection.update(row.id, (draft) => {
      Object.assign(draft, row);
    });

    return;
  }

  collection.insert(row);
}
