export type ItemId = "copper-ore" | "tin-ore" | "bronze-bar";

export const ITEM_IDS: ReadonlyArray<ItemId> = ["copper-ore", "tin-ore", "bronze-bar"];

export const ITEM_NAMES: Readonly<Record<ItemId, string>> = {
  "copper-ore": "Copper ore",
  "tin-ore": "Tin ore",
  "bronze-bar": "Bronze bar",
};
