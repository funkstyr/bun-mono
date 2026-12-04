import { type } from "arktype";
import { expect, test } from "vitest";

import { MAX_LEVEL } from "../progression/xp-curve";
import { ACTIONS, actionsForSkill } from "./catalog";
import { ITEM_IDS } from "./items";
import { SKILL_IDS } from "./skills";

const itemStack = type({ item: type.enumerated(...ITEM_IDS), count: "number.integer > 0" });

const actionSchema = type({
  id: "string > 0",
  skill: type.enumerated(...SKILL_IDS),
  name: "string > 0",
  intervalMs: "number.integer > 0",
  xp: "number.integer > 0",
  levelRequirement: `1 <= number.integer <= ${MAX_LEVEL}`,
  inputs: itemStack.array(),
  outputs: itemStack.array().atLeastLength(1),
});

test("every Action in the catalog passes validation", () => {
  const invalid = ACTIONS.filter((action) => actionSchema(action) instanceof type.errors);

  expect(invalid.map((action) => action.id)).toEqual([]);
});

test("Action ids are unique", () => {
  const ids = ACTIONS.map((action) => action.id);

  expect(new Set(ids).size).toBe(ids.length);
});

test("every input Item is produced by some Action", () => {
  const produced = new Set(ACTIONS.flatMap((action) => action.outputs.map((s) => s.item)));

  const unproduced = ACTIONS.flatMap((action) => action.inputs.map((s) => s.item)).filter(
    (item) => !produced.has(item),
  );

  expect(unproduced).toEqual([]);
});

test("every Skill has at least one Action at Level 1", () => {
  const withoutStarter = SKILL_IDS.filter(
    (skill) => !ACTIONS.some((a) => a.skill === skill && a.levelRequirement === 1),
  );

  expect(withoutStarter).toEqual([]);
});

test("every input can be produced at or below the Level of the Action that needs it", () => {
  const blocked = ACTIONS.flatMap((action) =>
    action.inputs
      .filter(
        ({ item }) =>
          !ACTIONS.some(
            (producer) =>
              producer.levelRequirement <= action.levelRequirement &&
              producer.outputs.some((output) => output.item === item),
          ),
      )
      .map(({ item }) => `${action.id} needs ${item}`),
  );

  expect(blocked).toEqual([]);
});

test("an Action taking one each of several Items makes one output per Item", () => {
  const mismatched = ACTIONS.filter(
    (action) =>
      action.inputs.length > 1 &&
      action.inputs.every((input) => input.count === 1) &&
      action.outputs[0]?.count !== action.inputs.length,
  ).map((action) => action.id);

  expect(mismatched).toEqual([]);
});

function levelsFor(skill: string): ReadonlyArray<number> {
  return [
    ...new Set(ACTIONS.filter((a) => a.skill === skill).map((a) => a.levelRequirement)),
  ].toSorted((a, b) => a - b);
}

test("each Skill has Actions at every Tier Level", () => {
  expect(levelsFor("mining")).toEqual([1, 10, 15, 22, 30, 45, 60, 75, 90]);
  expect(levelsFor("fishing")).toEqual([1, 8, 15, 22, 30, 40, 50, 62, 75, 88]);
  expect(levelsFor("woodcutting")).toEqual([1, 10, 15, 22, 30, 45, 60, 75, 90]);
  expect(levelsFor("cooking")).toEqual([1, 8, 15, 22, 30, 40, 50, 62, 75, 88]);
  expect(ACTIONS.filter((a) => a.id.startsWith("smelt-")).map((a) => a.levelRequirement)).toEqual([
    1, 10, 15, 22, 30, 45, 60, 75, 90,
  ]);
});

const TREES = actionsForSkill("woodcutting");

test("Woodcutting has ten trees, each chopping one log of its own and nothing else", () => {
  const logs = TREES.map((tree) => tree.outputs.map((s) => s.item));

  expect(TREES).toHaveLength(10);
  expect(TREES.every((tree) => tree.skill === "woodcutting" && tree.inputs.length === 0)).toBe(
    true,
  );
  expect(logs.every((out) => out.length === 1)).toBe(true);
  expect(new Set(logs.flat()).size).toBe(TREES.length);
  expect(TREES.every((tree) => tree.outputs[0]?.count === 1)).toBe(true);
});

// A tree's [Level Requirement, interval, XP]; trees sharing a Level are equals.
const climb = TREES.map((tree) => [tree.levelRequirement, tree.intervalMs, tree.xp] as const);

test("higher Woodcutting trees need a higher Level, take longer and give more XP", () => {
  const steps = climb.slice(1).map(([level, ms, xp], i) => {
    const [prevLevel, prevMs, prevXp] = climb[i] ?? [0, 0, 0];

    return level === prevLevel ? ms === prevMs && xp === prevXp : ms > prevMs && xp > prevXp;
  });

  expect(climb[0]).toEqual([1, 3000, 5]);
  expect(climb.map(([level]) => level)).toEqual(
    climb.map(([level]) => level).toSorted((a, b) => a - b),
  );
  expect(steps.every(Boolean)).toBe(true);
  expect(climb.at(-1)?.[1]).toBe(9000);
});
