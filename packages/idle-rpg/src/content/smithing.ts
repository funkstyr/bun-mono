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
];
