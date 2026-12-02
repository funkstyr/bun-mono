import type { Action } from "./action";

export const FISHING_ACTIONS: ReadonlyArray<Action> = [
  {
    id: "catch-shrimp",
    skill: "fishing",
    name: "Catch shrimp",
    intervalMs: 3000,
    xp: 5,
    levelRequirement: 1,
    inputs: [],
    outputs: [{ item: "raw-shrimp", count: 1 }],
  },
];
