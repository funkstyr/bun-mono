import type { ItemId } from "./items";
import type { SkillId } from "./skills";
import type { BarMetal, Gear, Metal } from "./smithing";

export type ActionId =
  | "mine-copper-ore"
  | "mine-tin-ore"
  | "mine-silver-ore"
  | "mine-iron-ore"
  | "mine-gold-ore"
  | "mine-coal"
  | "mine-mithril-ore"
  | "mine-adamantite-ore"
  | "mine-orichalcum-ore"
  | "mine-starmetal-ore"
  | "catch-shrimp"
  | "catch-sardine"
  | "catch-trout"
  | "catch-pike"
  | "catch-salmon"
  | "catch-tuna"
  | "catch-lobster"
  | "catch-swordfish"
  | "catch-shark"
  | "catch-anglerfish"
  | "cook-shrimp"
  | "cook-sardine"
  | "cook-trout"
  | "cook-pike"
  | "cook-salmon"
  | "cook-tuna"
  | "cook-lobster"
  | "cook-swordfish"
  | "cook-shark"
  | "cook-anglerfish"
  | "chop-oak"
  | "chop-birch"
  | "chop-willow"
  | "chop-maple"
  | "chop-chestnut"
  | "chop-yew"
  | "chop-redwood"
  | "chop-ebony"
  | "chop-ironbark"
  | "chop-starwood"
  | `smelt-${BarMetal}-bar`
  | `smith-${Metal}-${Gear}`;

export type ItemStack = { item: ItemId; count: number };

// A sub-heading within a Skill's Actions (Smithing: "Bars", then one per metal),
// drawn with its icon Item.
export type ActionGroup = { name: string; icon: ItemId };

export type Action = {
  id: ActionId;
  skill: SkillId;
  name: string;
  intervalMs: number;
  xp: number;
  levelRequirement: number;
  inputs: ReadonlyArray<ItemStack>;
  outputs: ReadonlyArray<ItemStack>;
  group?: ActionGroup;
};
