import type { Action } from "./action";

// Cooked fish has no use yet: combat (v2+) is its intended sink.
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
  {
    id: "cook-trout",
    skill: "cooking",
    name: "Cook trout",
    intervalMs: 4000,
    xp: 15,
    levelRequirement: 15,
    inputs: [{ item: "raw-trout", count: 1 }],
    outputs: [{ item: "cooked-trout", count: 1 }],
  },
  {
    id: "cook-salmon",
    skill: "cooking",
    name: "Cook salmon",
    intervalMs: 5000,
    xp: 25,
    levelRequirement: 30,
    inputs: [{ item: "raw-salmon", count: 1 }],
    outputs: [{ item: "cooked-salmon", count: 1 }],
  },
  {
    id: "cook-lobster",
    skill: "cooking",
    name: "Cook lobster",
    intervalMs: 6000,
    xp: 40,
    levelRequirement: 40,
    inputs: [{ item: "raw-lobster", count: 1 }],
    outputs: [{ item: "cooked-lobster", count: 1 }],
  },
];
