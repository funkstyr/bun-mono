import type { ItemId } from "./items";
import type { SkillId } from "./skills";

export type ActionId =
  | "mine-copper-ore"
  | "mine-tin-ore"
  | "smelt-bronze-bar"
  | "smith-bronze-pickaxe"
  | "smith-bronze-harpoon"
  | "catch-shrimp"
  | "cook-shrimp";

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
