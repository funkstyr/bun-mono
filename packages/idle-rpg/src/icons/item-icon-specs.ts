import type { ItemId } from "../content/items";

export type Glyph =
  | "ore"
  | "bar"
  | "pickaxe"
  | "harpoon"
  | "sword"
  | "axe"
  | "helmet"
  | "shield"
  | "legs"
  | "chestplate"
  | "fish"
  | "shrimp"
  | "lobster"
  | "swordfish"
  | "shark"
  | "anglerfish"
  | "log";

// How an Item is drawn: a Glyph tinted with its material or species colour,
// with steam over it once cooked.
export type ItemIconSpec = {
  glyph: Glyph;
  color: string;
  cooked: boolean;
};

const METAL = {
  copper: "#c8743a",
  tin: "#b9c2cb",
  silver: "#e6eaee",
  ironOre: "#a65632",
  gold: "#e8b830",
  coal: "#1e1e22",
  bronze: "#b5803f",
  iron: "#77818b",
  steel: "#9db0c2",
  mithril: "#4f86d9",
  adamant: "#2f9e6a",
  orichalcum: "#e0706a",
  starmetal: "#9a6cf0",
} as const;

const ore = (color: string): ItemIconSpec => ({ glyph: "ore", color, cooked: false });
const bar = (color: string): ItemIconSpec => ({ glyph: "bar", color, cooked: false });
const raw = (glyph: Glyph, color: string): ItemIconSpec => ({ glyph, color, cooked: false });
const cooked = (glyph: Glyph, color: string): ItemIconSpec => ({ glyph, color, cooked: true });

export const ITEM_ICONS: Readonly<Record<ItemId, ItemIconSpec>> = {
  "copper-ore": ore(METAL.copper),
  "tin-ore": ore(METAL.tin),
  "silver-ore": ore(METAL.silver),
  "iron-ore": ore(METAL.ironOre),
  "gold-ore": ore(METAL.gold),
  coal: ore(METAL.coal),
  "mithril-ore": ore(METAL.mithril),
  "adamantite-ore": ore(METAL.adamant),
  "orichalcum-ore": ore(METAL.orichalcum),
  "starmetal-ore": ore(METAL.starmetal),
  "bronze-bar": bar(METAL.bronze),
  "silver-bar": bar(METAL.silver),
  "iron-bar": bar(METAL.iron),
  "gold-bar": bar(METAL.gold),
  "steel-bar": bar(METAL.steel),
  "mithril-bar": bar(METAL.mithril),
  "adamant-bar": bar(METAL.adamant),
  "orichalcum-bar": bar(METAL.orichalcum),
  "starmetal-bar": bar(METAL.starmetal),
  "bronze-axe": raw("axe", METAL.bronze),
  "bronze-helmet": raw("helmet", METAL.bronze),
  "bronze-pickaxe": raw("pickaxe", METAL.bronze),
  "bronze-harpoon": raw("harpoon", METAL.bronze),
  "bronze-sword": raw("sword", METAL.bronze),
  "bronze-shield": raw("shield", METAL.bronze),
  "bronze-legs": raw("legs", METAL.bronze),
  "bronze-chestplate": raw("chestplate", METAL.bronze),
  "iron-axe": raw("axe", METAL.iron),
  "iron-helmet": raw("helmet", METAL.iron),
  "iron-pickaxe": raw("pickaxe", METAL.iron),
  "iron-harpoon": raw("harpoon", METAL.iron),
  "iron-sword": raw("sword", METAL.iron),
  "iron-shield": raw("shield", METAL.iron),
  "iron-legs": raw("legs", METAL.iron),
  "iron-chestplate": raw("chestplate", METAL.iron),
  "steel-axe": raw("axe", METAL.steel),
  "steel-helmet": raw("helmet", METAL.steel),
  "steel-pickaxe": raw("pickaxe", METAL.steel),
  "steel-harpoon": raw("harpoon", METAL.steel),
  "steel-sword": raw("sword", METAL.steel),
  "steel-shield": raw("shield", METAL.steel),
  "steel-legs": raw("legs", METAL.steel),
  "steel-chestplate": raw("chestplate", METAL.steel),
  "mithril-axe": raw("axe", METAL.mithril),
  "mithril-helmet": raw("helmet", METAL.mithril),
  "mithril-pickaxe": raw("pickaxe", METAL.mithril),
  "mithril-harpoon": raw("harpoon", METAL.mithril),
  "mithril-sword": raw("sword", METAL.mithril),
  "mithril-shield": raw("shield", METAL.mithril),
  "mithril-legs": raw("legs", METAL.mithril),
  "mithril-chestplate": raw("chestplate", METAL.mithril),
  "adamant-axe": raw("axe", METAL.adamant),
  "adamant-helmet": raw("helmet", METAL.adamant),
  "adamant-pickaxe": raw("pickaxe", METAL.adamant),
  "adamant-harpoon": raw("harpoon", METAL.adamant),
  "adamant-sword": raw("sword", METAL.adamant),
  "adamant-shield": raw("shield", METAL.adamant),
  "adamant-legs": raw("legs", METAL.adamant),
  "adamant-chestplate": raw("chestplate", METAL.adamant),
  "orichalcum-axe": raw("axe", METAL.orichalcum),
  "orichalcum-helmet": raw("helmet", METAL.orichalcum),
  "orichalcum-pickaxe": raw("pickaxe", METAL.orichalcum),
  "orichalcum-harpoon": raw("harpoon", METAL.orichalcum),
  "orichalcum-sword": raw("sword", METAL.orichalcum),
  "orichalcum-shield": raw("shield", METAL.orichalcum),
  "orichalcum-legs": raw("legs", METAL.orichalcum),
  "orichalcum-chestplate": raw("chestplate", METAL.orichalcum),
  "starmetal-axe": raw("axe", METAL.starmetal),
  "starmetal-helmet": raw("helmet", METAL.starmetal),
  "starmetal-pickaxe": raw("pickaxe", METAL.starmetal),
  "starmetal-harpoon": raw("harpoon", METAL.starmetal),
  "starmetal-sword": raw("sword", METAL.starmetal),
  "starmetal-shield": raw("shield", METAL.starmetal),
  "starmetal-legs": raw("legs", METAL.starmetal),
  "starmetal-chestplate": raw("chestplate", METAL.starmetal),
  "raw-shrimp": raw("shrimp", "#c9b3a3"),
  "cooked-shrimp": cooked("shrimp", "#f08a5d"),
  "raw-sardine": raw("fish", "#9fb8cc"),
  "cooked-sardine": cooked("fish", "#c99a5b"),
  "raw-trout": raw("fish", "#9cae7a"),
  "cooked-trout": cooked("fish", "#d4a066"),
  "raw-pike": raw("fish", "#5f7f45"),
  "cooked-pike": cooked("fish", "#b98a4e"),
  "raw-salmon": raw("fish", "#e8876a"),
  "cooked-salmon": cooked("fish", "#e6a77a"),
  "raw-tuna": raw("fish", "#3d5f8a"),
  "cooked-tuna": cooked("fish", "#a87a5a"),
  "raw-lobster": raw("lobster", "#35577a"),
  "cooked-lobster": cooked("lobster", "#d8432f"),
  "raw-swordfish": raw("swordfish", "#5a7fa6"),
  "cooked-swordfish": cooked("swordfish", "#c48f62"),
  "raw-shark": raw("shark", "#7d8a96"),
  "cooked-shark": cooked("shark", "#b58363"),
  "raw-anglerfish": raw("anglerfish", "#6b5a4a"),
  "cooked-anglerfish": cooked("anglerfish", "#a8744a"),
  "oak-log": raw("log", "#9a6a3c"),
  "birch-log": raw("log", "#e9e4d4"),
  "willow-log": raw("log", "#8c9a5b"),
  "maple-log": raw("log", "#c0562f"),
  "chestnut-log": raw("log", "#7a4a2a"),
  "yew-log": raw("log", "#5c3a2e"),
  "redwood-log": raw("log", "#a33b2b"),
  "ebony-log": raw("log", "#2b2420"),
  "ironbark-log": raw("log", "#6d727a"),
  "starwood-log": raw("log", "#7e9ce8"),
};
