import { type } from "arktype";
import { expect, test } from "vitest";

import { memoryStorage } from "./browser-storage";
import { createRowCollection, remove, replaceRows, upsert } from "./row-collection";

const noteSchema = type({ id: "string", text: "string", stars: "number.integer >= 0" });

type Note = typeof noteSchema.infer;

function notes(storage = memoryStorage()) {
  return createRowCollection<Note, string>({ storageKey: "notes", storage, schema: noteSchema });
}

function stored(row: object & { id: string }): [string, { versionKey: string; data: object }] {
  return [`s:${row.id}`, { versionKey: "v", data: row }];
}

test("rows written through the collection load in a new one", () => {
  const storage = memoryStorage();

  upsert(notes(storage), { id: "a", text: "hi", stars: 1 });

  expect(notes(storage).toArray).toMatchObject([{ id: "a", text: "hi", stars: 1 }]);
});

test("upsert updates a row that exists", () => {
  const collection = notes();

  upsert(collection, { id: "a", text: "hi", stars: 1 });

  upsert(collection, { id: "a", text: "bye", stars: 2 });

  expect(collection.toArray).toMatchObject([{ id: "a", text: "bye", stars: 2 }]);
  expect(collection.get("a")).toMatchObject({ id: "a", text: "bye", stars: 2 });
  expect(collection.get("b")).toBeUndefined();
});

test("replaceRows deletes rows not given and keeps the rest", () => {
  const collection = notes();

  upsert(collection, { id: "a", text: "a", stars: 0 });

  upsert(collection, { id: "b", text: "b", stars: 0 });

  replaceRows(collection, [{ id: "b", text: "b2", stars: 3 }]);

  expect(collection.toArray).toMatchObject([{ id: "b", text: "b2", stars: 3 }]);
});

test("remove ignores a missing key", () => {
  const collection = notes();

  remove(collection, "nope");

  expect(collection.size).toBe(0);
});

test("a stored row that fails the schema is dropped on load, the others kept", () => {
  const storage = memoryStorage();

  storage.setItem(
    "notes",
    JSON.stringify(
      Object.fromEntries([
        stored({ id: "good", text: "ok", stars: 2 }),
        stored({ id: "bad", text: "ok", stars: -1 }),
      ]),
    ),
  );

  expect(notes(storage).toArray).toMatchObject([{ id: "good", text: "ok", stars: 2 }]);
  expect(storage.getItem("notes")).not.toContain('"bad"');
});

test("an entry whose key doesn't match its row id is dropped", () => {
  const storage = memoryStorage();

  storage.setItem(
    "notes",
    JSON.stringify({ "s:other": { versionKey: "v", data: { id: "a", text: "x", stars: 0 } } }),
  );

  expect(notes(storage).size).toBe(0);
});

test("stored text that isn't JSON loads as an empty collection", () => {
  const storage = memoryStorage();

  storage.setItem("notes", "{not json");

  expect(notes(storage).size).toBe(0);
  expect(storage.getItem("notes")).toBeNull();
});

test("without a schema only the stored structure is checked", () => {
  const storage = memoryStorage();

  storage.setItem(
    "loose",
    JSON.stringify({
      ...Object.fromEntries([stored({ id: "a", anything: true })]),
      "s:b": "not an entry",
    }),
  );

  const collection = createRowCollection<{ id: string }, string>({ storageKey: "loose", storage });

  expect(collection.toArray).toMatchObject([{ id: "a", anything: true }]);
});
