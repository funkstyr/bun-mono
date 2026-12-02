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
  {
    id: "catch-trout",
    skill: "fishing",
    name: "Catch trout",
    intervalMs: 4000,
    xp: 10,
    levelRequirement: 15,
    inputs: [],
    outputs: [{ item: "raw-trout", count: 1 }],
  },
  {
    id: "catch-salmon",
    skill: "fishing",
    name: "Catch salmon",
    intervalMs: 5000,
    xp: 18,
    levelRequirement: 30,
    inputs: [],
    outputs: [{ item: "raw-salmon", count: 1 }],
  },
  {
    id: "catch-lobster",
    skill: "fishing",
    name: "Catch lobster",
    intervalMs: 6000,
    xp: 30,
    levelRequirement: 40,
    inputs: [],
    outputs: [{ item: "raw-lobster", count: 1 }],
  },
];
