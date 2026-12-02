export type ItemId = "copper-ore" | "tin-ore" | "bronze-bar" | "raw-shrimp" | "cooked-shrimp";

export const ITEM_IDS: ReadonlyArray<ItemId> = [
  "copper-ore",
  "tin-ore",
  "bronze-bar",
  "raw-shrimp",
  "cooked-shrimp",
];

export const ITEM_NAMES: Readonly<Record<ItemId, string>> = {
  "copper-ore": "Copper ore",
  "tin-ore": "Tin ore",
  "bronze-bar": "Bronze bar",
  "raw-shrimp": "Raw shrimp",
  "cooked-shrimp": "Cooked shrimp",
};
