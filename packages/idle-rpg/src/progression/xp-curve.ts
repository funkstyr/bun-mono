export const MAX_LEVEL = 100;

// The XP to go from `level` to `level + 1`: a quadratic term keeps the early
// Levels from flying by, and the exponential term makes the late ones a long
// haul. Tuned so Level 30 takes about a night of the best Actions and Level 100
// a couple of thousand hours (see pacing.test.ts).
const BASE_COST = 60;
const COST_GROWTH = 1.14;
const QUADRATIC_COST = 12;

function levelCost(level: number): number {
  return Math.round(BASE_COST * COST_GROWTH ** (level - 1) + QUADRATIC_COST * level ** 2);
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
