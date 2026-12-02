import type { Collection, LocalStorageCollectionUtils } from "@tanstack/db";

export type RowCollection<TRow extends object, TKey extends string> = Collection<
  TRow,
  TKey,
  LocalStorageCollectionUtils,
  never,
  TRow
>;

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
