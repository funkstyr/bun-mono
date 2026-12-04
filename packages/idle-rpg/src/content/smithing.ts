import type { Action, ActionGroup, ItemStack } from "./action";

export type Metal =
  | "bronze"
  | "iron"
  | "steel"
  | "mithril"
  | "adamant"
  | "orichalcum"
  | "starmetal";

// Silver and gold are smelted but not (yet) smithed: a later crafting Skill is their sink.
export type BarMetal = Metal | "silver" | "gold";

export type Gear =
  | "axe"
  | "helmet"
  | "pickaxe"
  | "harpoon"
  | "sword"
  | "shield"
  | "legs"
  | "chestplate";

type BarRecipe = {
  level: number;
  ores: ReadonlyArray<ItemStack>;
  // An alloy of one each of several ores makes one bar per ore (copper + tin →
  // 2 bronze bars); coal is fuel, so ore + coal makes one bar.
  made: number;
  intervalMs: number;
  xp: number;
};

const one = (item: ItemStack["item"]): ItemStack => ({ item, count: 1 });
const coal = (count: number): ItemStack => ({ item: "coal", count });

const BARS: Readonly<Record<BarMetal, BarRecipe>> = {
  bronze: { level: 1, ores: [one("copper-ore"), one("tin-ore")], made: 2, intervalMs: 3000, xp: 8 },
  silver: { level: 10, ores: [one("silver-ore")], made: 1, intervalMs: 3500, xp: 14 },
  iron: { level: 15, ores: [one("iron-ore")], made: 1, intervalMs: 4000, xp: 20 },
  gold: { level: 22, ores: [one("gold-ore")], made: 1, intervalMs: 4500, xp: 28 },
  steel: { level: 30, ores: [one("iron-ore"), coal(2)], made: 1, intervalMs: 5000, xp: 36 },
  mithril: { level: 45, ores: [one("mithril-ore"), coal(4)], made: 1, intervalMs: 6000, xp: 55 },
  adamant: { level: 60, ores: [one("adamantite-ore"), coal(6)], made: 1, intervalMs: 7000, xp: 80 },
  orichalcum: {
    level: 75,
    ores: [one("orichalcum-ore"), coal(8)],
    made: 1,
    intervalMs: 8000,
    xp: 110,
  },
  starmetal: {
    level: 90,
    ores: [one("starmetal-ore"), coal(10)],
    made: 1,
    intervalMs: 9000,
    xp: 150,
  },
};

const METALS: ReadonlyArray<Metal> = [
  "bronze",
  "iron",
  "steel",
  "mithril",
  "adamant",
  "orichalcum",
  "starmetal",
];

// Each metal's gear unlocks at its bar's Level + `levelOffset` (≤ 9, so
// starmetal still fits under Level 100) and costs `bars` of it.
type GearRecipe = { gear: Gear; levelOffset: number; bars: number };

const GEAR: ReadonlyArray<GearRecipe> = [
  { gear: "axe", levelOffset: 1, bars: 1 },
  { gear: "helmet", levelOffset: 3, bars: 2 },
  { gear: "pickaxe", levelOffset: 5, bars: 2 },
  { gear: "harpoon", levelOffset: 5, bars: 2 },
  { gear: "sword", levelOffset: 6, bars: 3 },
  { gear: "shield", levelOffset: 7, bars: 3 },
  { gear: "legs", levelOffset: 8, bars: 4 },
  { gear: "chestplate", levelOffset: 9, bars: 5 },
];

// Per bar spent, gear pays 1.25× the XP of smelting it and takes 0.5 s longer.
const GEAR_XP_PER_BAR = 1.25;
const GEAR_MS_PER_BAR = 500;

const BARS_GROUP: ActionGroup = { name: "Bars", icon: "bronze-bar" };

function smelt(metal: BarMetal): Action {
  const bar = BARS[metal];

  return {
    id: `smelt-${metal}-bar`,
    skill: "smithing",
    name: `Smelt ${metal} bar`,
    intervalMs: bar.intervalMs,
    xp: bar.xp,
    levelRequirement: bar.level,
    inputs: bar.ores,
    outputs: [{ item: `${metal}-bar`, count: bar.made }],
    group: BARS_GROUP,
  };
}

function smithAll(metal: Metal): ReadonlyArray<Action> {
  const bar = BARS[metal];

  const group: ActionGroup = {
    name: metal.charAt(0).toUpperCase() + metal.slice(1),
    icon: `${metal}-bar`,
  };

  return GEAR.map(({ gear, levelOffset, bars }) => ({
    id: `smith-${metal}-${gear}`,
    skill: "smithing",
    name: `Smith ${metal} ${gear}`,
    intervalMs: bar.intervalMs + bars * GEAR_MS_PER_BAR,
    xp: Math.round(bar.xp * bars * GEAR_XP_PER_BAR),
    levelRequirement: bar.level + levelOffset,
    inputs: [{ item: `${metal}-bar`, count: bars }],
    outputs: [{ item: `${metal}-${gear}`, count: 1 }],
    group,
  }));
}

const BAR_METALS: ReadonlyArray<BarMetal> = [
  "bronze",
  "silver",
  "iron",
  "gold",
  "steel",
  "mithril",
  "adamant",
  "orichalcum",
  "starmetal",
];

// Grouped for the Smithing sub-tabs: every bar first, then each metal's gear.
// Pickaxes, harpoons and axes are Tools (Mining, Fishing, Woodcutting); the other
// gear waits on a later sink — combat for arms and armour — like cooked fish.
export const SMITHING_ACTIONS: ReadonlyArray<Action> = [
  ...BAR_METALS.map(smelt),
  ...METALS.flatMap(smithAll),
];
