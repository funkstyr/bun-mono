import type { ItemId } from "./items";
import type { SkillId } from "./skills";

export type ActionId =
  | "mine-copper-ore"
  | "mine-tin-ore"
  | "mine-iron-ore"
  | "mine-coal"
  | "mine-mithril-ore"
  | "smelt-bronze-bar"
  | "smith-bronze-pickaxe"
  | "smith-bronze-harpoon"
  | "smelt-iron-bar"
  | "smith-iron-pickaxe"
  | "smith-iron-harpoon"
  | "smelt-steel-bar"
  | "smith-steel-pickaxe"
  | "smith-steel-harpoon"
  | "smelt-mithril-bar"
  | "smith-mithril-pickaxe"
  | "smith-mithril-harpoon"
  | "catch-shrimp"
  | "catch-trout"
  | "catch-salmon"
  | "catch-lobster"
  | "cook-shrimp"
  | "cook-trout"
  | "cook-salmon"
  | "cook-lobster";

export type ItemStack = { item: ItemId; count: number };

export type Action = {
  id: ActionId;
  skill: SkillId;
  name: string;
  intervalMs: number;
  xp: number;
  levelRequirement: number;
  inputs: ReadonlyArray<ItemStack>;
  outputs: ReadonlyArray<ItemStack>;
};
