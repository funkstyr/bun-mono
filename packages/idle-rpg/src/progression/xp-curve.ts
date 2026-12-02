export const MAX_LEVEL = 100;

// The XP to go from `level` to `level + 1`: a quadratic term keeps the early
// Levels from flying by, and the exponential term makes the late ones a long
// haul. Past Level 40 a steep extra term puts most of the curve above it, so one
// 7-day Offline Cap can't carry a Skill to Level 50. Tuned so Level 30 takes
// about a night of the best Actions, Level 40 under a day, Level 50 over a week
// and Level 100 thousands of hours (see pacing.test.ts).
//
// Retuning is safe for players: a Save stores XP, never Levels, so a new curve
// can move a Skill's Level but never takes away XP already earned.
const BASE_COST = 60;
const COST_GROWTH = 1.14;
const QUADRATIC_COST = 12;
const LATE_FROM = 40;
const LATE_COST = 40_000;
const LATE_POWER = 1.5;

function levelCost(level: number): number {
  const late = LATE_COST * Math.max(level - LATE_FROM, 0) ** LATE_POWER;

  return Math.round(BASE_COST * COST_GROWTH ** (level - 1) + QUADRATIC_COST * level ** 2 + late);
}

// LEVEL_XP[n] is the total XP that reaches level n + 1.
const LEVEL_XP: ReadonlyArray<number> = Array.from({ length: MAX_LEVEL }, (_, index) => {
  let total = 0;

  for (let level = 1; level <= index; level++) {
    total += levelCost(level);
  }

  return total;
});

export type LevelProgress = {
  level: number;
  xpIntoLevel: number;
  nextLevelXp: number | null;
  fraction: number;
};

export function xpForLevel(level: number): number {
  const clamped = Math.min(Math.max(Math.trunc(level), 1), MAX_LEVEL);

  return LEVEL_XP[clamped - 1] ?? 0;
}

export function levelForXp(xp: number): number {
  let level = 1;

  while (level < MAX_LEVEL && xpForLevel(level + 1) <= xp) {
    level++;
  }

  return level;
}

export function levelProgress(xp: number): LevelProgress {
  const level = levelForXp(xp);
  const levelXp = xpForLevel(level);

  if (level === MAX_LEVEL) {
    return { level, xpIntoLevel: xp - levelXp, nextLevelXp: null, fraction: 1 };
  }

  const nextLevelXp = xpForLevel(level + 1);

  return {
    level,
    xpIntoLevel: xp - levelXp,
    nextLevelXp,
    fraction: (xp - levelXp) / (nextLevelXp - levelXp),
  };
}
