import type { Action } from "./action";

export const MINING_ACTIONS: ReadonlyArray<Action> = [
  {
    id: "mine-copper-ore",
    skill: "mining",
    name: "Mine copper ore",
    intervalMs: 3000,
    xp: 5,
    levelRequirement: 1,
    inputs: [],
    outputs: [{ item: "copper-ore", count: 1 }],
  },
];
