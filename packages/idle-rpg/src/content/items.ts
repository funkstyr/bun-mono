export type ItemId =
  | "copper-ore"
  | "tin-ore"
  | "bronze-bar"
  | "bronze-pickaxe"
  | "bronze-harpoon"
  | "raw-shrimp"
  | "cooked-shrimp";

export const ITEM_IDS: ReadonlyArray<ItemId> = [
  "copper-ore",
  "tin-ore",
  "bronze-bar",
  "bronze-pickaxe",
  "bronze-harpoon",
  "raw-shrimp",
  "cooked-shrimp",
];

export const ITEM_NAMES: Readonly<Record<ItemId, string>> = {
  "copper-ore": "Copper ore",
  "tin-ore": "Tin ore",
  "bronze-bar": "Bronze bar",
  "bronze-pickaxe": "Bronze pickaxe",
  "bronze-harpoon": "Bronze harpoon",
  "raw-shrimp": "Raw shrimp",
  "cooked-shrimp": "Cooked shrimp",
};
