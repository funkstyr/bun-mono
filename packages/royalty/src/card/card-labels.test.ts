import { expect, test } from "vitest";

import { suitClassName } from "./card-labels";

test("hearts and diamonds are red in light and a lighter red in dark", () => {
  expect(suitClassName("H")).toBe("text-red-700 dark:text-red-400");
  expect(suitClassName("D")).toBe("text-red-700 dark:text-red-400");
});

test("clubs and spades take the text colour", () => {
  expect(suitClassName("C")).toBe("text-foreground");
  expect(suitClassName("S")).toBe("text-foreground");
});
