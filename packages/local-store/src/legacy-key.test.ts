import { expect, test } from "vitest";

import { memoryStorage, perStorage } from "./browser-storage";
import { migrateLegacyKey } from "./legacy-key";

test("the legacy key is handed to migrate once, then removed", () => {
  const storage = memoryStorage();
  const seen: Array<string> = [];

  storage.setItem("old", "blob");

  migrateLegacyKey(storage, "old", (raw) => seen.push(raw));

  migrateLegacyKey(storage, "old", (raw) => seen.push(raw));

  expect(seen).toEqual(["blob"]);
  expect(storage.getItem("old")).toBeNull();
});

test("a migrate that throws keeps the legacy key for the next load", () => {
  const storage = memoryStorage();

  storage.setItem("old", "blob");

  expect(() =>
    migrateLegacyKey(storage, "old", () => {
      throw new Error("storage full");
    }),
  ).toThrow("storage full");
  expect(storage.getItem("old")).toBe("blob");
});

test("perStorage makes one value for the page's storage", () => {
  let made = 0;

  const get = perStorage(() => {
    made += 1;

    return { made };
  });

  expect(get()).toBe(get());
  expect(made).toBe(1);
});
