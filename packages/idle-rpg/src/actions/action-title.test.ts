import { expect, test } from "vitest";

import { getAction } from "../content/catalog";
import { actionTitle } from "./action-title";

test("a gathering card is titled by what it gathers, in Title Case", () => {
  expect(actionTitle(getAction("mine-copper-ore"))).toBe("Copper Ore");
  expect(actionTitle(getAction("mine-coal"))).toBe("Coal");
  expect(actionTitle(getAction("catch-shrimp"))).toBe("Shrimp");
});

test("a grouped Smithing card is titled by what it makes, in Title Case", () => {
  expect(actionTitle(getAction("smelt-bronze-bar"))).toBe("Bronze Bar");
  expect(actionTitle(getAction("smith-bronze-chestplate"))).toBe("Bronze Chestplate");
});

test("an ungrouped Action with inputs keeps its full name", () => {
  expect(actionTitle(getAction("cook-trout"))).toBe("Cook trout");
});
