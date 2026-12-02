import { describe, expect, test } from "vitest";

import { MAX_LEVEL, levelForXp, levelProgress, xpForLevel } from "./xp-curve";

describe("xp curve", () => {
  test("level 1 starts at 0 XP", () => {
    expect(xpForLevel(1)).toBe(0);
    expect(levelForXp(0)).toBe(1);
  });

  test("each level costs more XP than the one before", () => {
    for (let level = 3; level <= MAX_LEVEL; level++) {
      const step = xpForLevel(level) - xpForLevel(level - 1);
      const previousStep = xpForLevel(level - 1) - xpForLevel(level - 2);

      expect(step).toBeGreaterThan(previousStep);
    }
  });

  test("levelForXp inverts xpForLevel at every level", () => {
    for (let level = 1; level <= MAX_LEVEL; level++) {
      expect(levelForXp(xpForLevel(level))).toBe(level);
    }
  });

  test("one XP short of a level stays on the level below", () => {
    expect(levelForXp(xpForLevel(2) - 1)).toBe(1);
  });

  test("the level is capped at 100 however much XP accumulates", () => {
    expect(MAX_LEVEL).toBe(100);
    expect(levelForXp(xpForLevel(MAX_LEVEL) * 10)).toBe(MAX_LEVEL);
  });
});

describe("level progress", () => {
  test("reports XP into the level and the fraction to the next one", () => {
    const halfway = (xpForLevel(2) - xpForLevel(1)) / 2;

    expect(levelProgress(halfway)).toEqual({
      level: 1,
      xpIntoLevel: halfway,
      nextLevelXp: xpForLevel(2),
      fraction: 0.5,
    });
  });

  test("is full with no next level at the cap", () => {
    const progress = levelProgress(xpForLevel(MAX_LEVEL) + 500);

    expect(progress.level).toBe(MAX_LEVEL);
    expect(progress.nextLevelXp).toBeNull();
    expect(progress.fraction).toBe(1);
  });
});
