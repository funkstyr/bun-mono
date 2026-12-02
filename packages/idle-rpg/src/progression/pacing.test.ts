import { expect, test } from "vitest";

import { ACTIONS, actionsForSkill } from "../content/catalog";
import type { ItemId } from "../content/items";
import type { SkillId } from "../content/skills";
import { TOOLS } from "../content/tools";
import { OFFLINE_CAP_MS } from "../engine/engine";
import { MAX_LEVEL, xpForLevel } from "./xp-curve";

const HOUR_MS = 3_600_000;

const GATHERING = ["mining", "fishing"] as const;

function smithingLevelFor(item: ItemId): number {
  return (
    ACTIONS.find((action) => action.outputs.some((output) => output.item === item))
      ?.levelRequirement ?? Number.POSITIVE_INFINITY
  );
}

// The best XP per ms a gathering Skill earns at a Level, holding every Tool
// Smithing could have made by the same Level.
function bestXpPerMs(skill: SkillId, level: number): number {
  const bonus = Math.max(
    0,
    ...TOOLS.filter((tool) => tool.skill === skill && smithingLevelFor(tool.item) <= level).map(
      (tool) => tool.speedBonus,
    ),
  );

  return Math.max(
    ...actionsForSkill(skill)
      .filter((action) => action.levelRequirement <= level)
      .map((action) => action.xp / (action.intervalMs * (1 - bonus))),
  );
}

// Action time to train from Level 1 to `target` always running the best Action.
function msToReach(skill: SkillId, target: number): number {
  let ms = 0;

  for (let level = 1; level < target; level++) {
    ms += (xpForLevel(level + 1) - xpForLevel(level)) / bestXpPerMs(skill, level);
  }

  return ms;
}

test.each(GATHERING)("%s reaches Level 2 within the first minute", (skill) => {
  expect(msToReach(skill, 2)).toBeLessThan(60_000);
});

test.each(GATHERING)("%s reaches Level 40 within a day of play", (skill) => {
  expect(msToReach(skill, 40)).toBeLessThan(24 * HOUR_MS);
});

test.each(GATHERING)("one Offline Cap of %s from Level 1 stays short of Level 50", (skill) => {
  expect(msToReach(skill, 50)).toBeGreaterThan(OFFLINE_CAP_MS);
});

test.each(GATHERING)("%s takes over a thousand hours to reach the max Level", (skill) => {
  expect(msToReach(skill, MAX_LEVEL)).toBeGreaterThan(1000 * HOUR_MS);
});
