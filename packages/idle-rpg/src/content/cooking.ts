import type { Action } from "./action";

// Cooked shrimp has no use yet: combat (v2+) is its intended sink.
export const COOKING_ACTIONS: ReadonlyArray<Action> = [
  {
    id: "cook-shrimp",
    skill: "cooking",
    name: "Cook shrimp",
    intervalMs: 3000,
    xp: 8,
    levelRequirement: 1,
    inputs: [{ item: "raw-shrimp", count: 1 }],
    outputs: [{ item: "cooked-shrimp", count: 1 }],
  },
];
