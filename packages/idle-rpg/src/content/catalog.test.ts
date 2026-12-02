import { type } from "arktype";
import { expect, test } from "vitest";

import { MAX_LEVEL } from "../progression/xp-curve";
import { ACTIONS } from "./catalog";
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
  expect(levelsFor("woodcutting")).toEqual([1]);
  expect(levelsFor("cooking")).toEqual([1, 8, 15, 22, 30, 40, 50, 62, 75, 88]);
  expect(ACTIONS.filter((a) => a.id.startsWith("smelt-")).map((a) => a.levelRequirement)).toEqual([
    1, 10, 15, 22, 30, 45, 60, 75, 90,
  ]);
});
