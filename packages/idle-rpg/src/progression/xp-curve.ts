export const MAX_LEVEL = 50;

const FIRST_LEVEL_COST = 40;
const COST_GROWTH = 1.1;

// LEVEL_XP[n] is the total XP that reaches level n + 1.
const LEVEL_XP: ReadonlyArray<number> = Array.from({ length: MAX_LEVEL }, (_, index) => {
  let total = 0;

  for (let level = 1; level <= index; level++) {
    total += Math.round(FIRST_LEVEL_COST * COST_GROWTH ** (level - 1));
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
