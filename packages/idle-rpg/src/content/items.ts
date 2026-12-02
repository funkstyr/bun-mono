export type ItemId =
  | "copper-ore"
  | "tin-ore"
  | "iron-ore"
  | "coal"
  | "mithril-ore"
  | "bronze-bar"
  | "iron-bar"
  | "steel-bar"
  | "mithril-bar"
  | "bronze-pickaxe"
  | "iron-pickaxe"
  | "steel-pickaxe"
  | "mithril-pickaxe"
  | "bronze-harpoon"
  | "iron-harpoon"
  | "steel-harpoon"
  | "mithril-harpoon"
  | "raw-shrimp"
  | "cooked-shrimp"
  | "raw-trout"
  | "cooked-trout"
  | "raw-salmon"
  | "cooked-salmon"
  | "raw-lobster"
  | "cooked-lobster";

export const ITEM_IDS: ReadonlyArray<ItemId> = [
  "copper-ore",
  "tin-ore",
  "iron-ore",
  "coal",
  "mithril-ore",
  "bronze-bar",
  "iron-bar",
  "steel-bar",
  "mithril-bar",
  "bronze-pickaxe",
  "iron-pickaxe",
  "steel-pickaxe",
  "mithril-pickaxe",
  "bronze-harpoon",
  "iron-harpoon",
  "steel-harpoon",
  "mithril-harpoon",
  "raw-shrimp",
  "cooked-shrimp",
  "raw-trout",
  "cooked-trout",
  "raw-salmon",
  "cooked-salmon",
  "raw-lobster",
  "cooked-lobster",
];

export const ITEM_NAMES: Readonly<Record<ItemId, string>> = {
  "copper-ore": "Copper ore",
  "tin-ore": "Tin ore",
  "iron-ore": "Iron ore",
  coal: "Coal",
  "mithril-ore": "Mithril ore",
  "bronze-bar": "Bronze bar",
  "iron-bar": "Iron bar",
  "steel-bar": "Steel bar",
  "mithril-bar": "Mithril bar",
  "bronze-pickaxe": "Bronze pickaxe",
  "iron-pickaxe": "Iron pickaxe",
  "steel-pickaxe": "Steel pickaxe",
  "mithril-pickaxe": "Mithril pickaxe",
  "bronze-harpoon": "Bronze harpoon",
  "iron-harpoon": "Iron harpoon",
  "steel-harpoon": "Steel harpoon",
  "mithril-harpoon": "Mithril harpoon",
  "raw-shrimp": "Raw shrimp",
  "cooked-shrimp": "Cooked shrimp",
  "raw-trout": "Raw trout",
  "cooked-trout": "Cooked trout",
  "raw-salmon": "Raw salmon",
  "cooked-salmon": "Cooked salmon",
  "raw-lobster": "Raw lobster",
  "cooked-lobster": "Cooked lobster",
};
