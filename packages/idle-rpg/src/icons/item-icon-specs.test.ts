import { expect, test } from "vitest";

import { ACTIONS } from "../content/catalog";
import { ITEM_IDS } from "../content/items";
import type { ItemId } from "../content/items";
import { ITEM_ICONS } from "./item-icon-specs";

const look = (item: ItemId): string => JSON.stringify(ITEM_ICONS[item]);

test("no two Items share an icon", () => {
  expect(new Set(ITEM_IDS.map(look)).size).toBe(ITEM_IDS.length);
});

test("no two Actions share an icon", () => {
  const products = ACTIONS.flatMap((action) => action.outputs.slice(0, 1).map((s) => s.item));

  expect(products).toHaveLength(ACTIONS.length);
  expect(new Set(products.map(look)).size).toBe(ACTIONS.length);
});
