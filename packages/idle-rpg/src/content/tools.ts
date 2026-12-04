import type { ItemId } from "./items";
import type { SkillId } from "./skills";

type Tier = 1 | 2 | 3 | 4 | 5 | 6 | 7;

// A Tool shortens the interval of every Action in its gathering Skill.
export type Tool = {
  item: ItemId;
  skill: SkillId;
  tier: Tier;
  speedBonus: number;
};

export const TOOLS: ReadonlyArray<Tool> = [
  { item: "bronze-pickaxe", skill: "mining", tier: 1, speedBonus: 0.1 },
  { item: "iron-pickaxe", skill: "mining", tier: 2, speedBonus: 0.2 },
  { item: "steel-pickaxe", skill: "mining", tier: 3, speedBonus: 0.3 },
  { item: "mithril-pickaxe", skill: "mining", tier: 4, speedBonus: 0.4 },
  { item: "adamant-pickaxe", skill: "mining", tier: 5, speedBonus: 0.5 },
  { item: "orichalcum-pickaxe", skill: "mining", tier: 6, speedBonus: 0.6 },
  { item: "starmetal-pickaxe", skill: "mining", tier: 7, speedBonus: 0.7 },
  { item: "bronze-harpoon", skill: "fishing", tier: 1, speedBonus: 0.1 },
  { item: "iron-harpoon", skill: "fishing", tier: 2, speedBonus: 0.2 },
  { item: "steel-harpoon", skill: "fishing", tier: 3, speedBonus: 0.3 },
  { item: "mithril-harpoon", skill: "fishing", tier: 4, speedBonus: 0.4 },
  { item: "adamant-harpoon", skill: "fishing", tier: 5, speedBonus: 0.5 },
  { item: "orichalcum-harpoon", skill: "fishing", tier: 6, speedBonus: 0.6 },
  { item: "starmetal-harpoon", skill: "fishing", tier: 7, speedBonus: 0.7 },
  { item: "bronze-axe", skill: "woodcutting", tier: 1, speedBonus: 0.1 },
  { item: "iron-axe", skill: "woodcutting", tier: 2, speedBonus: 0.2 },
  { item: "steel-axe", skill: "woodcutting", tier: 3, speedBonus: 0.3 },
  { item: "mithril-axe", skill: "woodcutting", tier: 4, speedBonus: 0.4 },
  { item: "adamant-axe", skill: "woodcutting", tier: 5, speedBonus: 0.5 },
  { item: "orichalcum-axe", skill: "woodcutting", tier: 6, speedBonus: 0.6 },
  { item: "starmetal-axe", skill: "woodcutting", tier: 7, speedBonus: 0.7 },
];

const TOOL_ITEMS: ReadonlySet<ItemId> = new Set(TOOLS.map((tool) => tool.item));

export function isTool(item: ItemId): boolean {
  return TOOL_ITEMS.has(item);
}

// The highest-Tier Tool held for a Skill; applied automatically, never equipped.
export function bestTool(
  skill: SkillId,
  items: Readonly<Partial<Record<ItemId, number>>>,
  tools: ReadonlyArray<Tool> = TOOLS,
): Tool | null {
  const held = tools.filter((tool) => tool.skill === skill && (items[tool.item] ?? 0) > 0);

  return held.reduce<Tool | null>(
    (best, tool) => (best === null || tool.tier > best.tier ? tool : best),
    null,
  );
}
