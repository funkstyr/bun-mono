import type { Action } from "./action";

export const SMITHING_ACTIONS: ReadonlyArray<Action> = [
  {
    id: "smelt-bronze-bar",
    skill: "smithing",
    name: "Smelt bronze bar",
    intervalMs: 3000,
    xp: 8,
    levelRequirement: 1,
    inputs: [
      { item: "copper-ore", count: 1 },
      { item: "tin-ore", count: 1 },
    ],
    outputs: [{ item: "bronze-bar", count: 1 }],
  },
  {
    id: "smith-bronze-pickaxe",
    skill: "smithing",
    name: "Smith bronze pickaxe",
    intervalMs: 4000,
    xp: 20,
    levelRequirement: 6,
    inputs: [{ item: "bronze-bar", count: 2 }],
    outputs: [{ item: "bronze-pickaxe", count: 1 }],
  },
  {
    id: "smith-bronze-harpoon",
    skill: "smithing",
    name: "Smith bronze harpoon",
    intervalMs: 4000,
    xp: 20,
    levelRequirement: 6,
    inputs: [{ item: "bronze-bar", count: 2 }],
    outputs: [{ item: "bronze-harpoon", count: 1 }],
  },
];
