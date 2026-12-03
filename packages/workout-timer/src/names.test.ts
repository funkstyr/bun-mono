import { expect, test } from "vitest";

import { copyName, uniqueName } from "./names";

const named = (...names: Array<string>) => names.map((name) => ({ name }));

test("a free name is kept as is", () => {
  expect(uniqueName("Tabata", named("HIIT"))).toBe("Tabata");
});

test("a taken name gets the first free number", () => {
  expect(uniqueName("Tabata", named("Tabata", "Tabata (2)"))).toBe("Tabata (3)");
});

test("a copy is named (copy), then (copy N)", () => {
  expect(copyName("Tabata", named("Tabata"))).toBe("Tabata (copy)");
  expect(copyName("Tabata", named("Tabata (copy)", "Tabata (copy 2)"))).toBe("Tabata (copy 3)");
});
