import type { Action } from "./action";

export const WOODCUTTING_ACTIONS: ReadonlyArray<Action> = [
  {
    id: "chop-oak",
    skill: "woodcutting",
    name: "Chop oak",
    intervalMs: 3000,
    xp: 5,
    levelRequirement: 1,
    inputs: [],
    outputs: [{ item: "oak-log", count: 1 }],
  },
];
