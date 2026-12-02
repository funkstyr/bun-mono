import type { ItemId } from "./items";
import type { SkillId } from "./skills";

export type ActionId = "mine-copper-ore";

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
