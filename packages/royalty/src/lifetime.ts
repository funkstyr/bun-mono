// Lifetime and per-Session role tallies, shared by the storage collections
// and the legacy `royalty:v1` reader.

export type RoleCounts = { king: number; queen: number; third: number; joker: number };

export type LifetimeBlob = {
  gamesPlayed: number;
  kings: number;
  queens: number;
  thirds: number;
  jokers: number;
  longestKingStreak: number;
  longestJokerStreak: number;
  currentKingStreak: number;
  currentJokerStreak: number;
};

export function emptyLifetime(): LifetimeBlob {
  return {
    gamesPlayed: 0,
    kings: 0,
    queens: 0,
    thirds: 0,
    jokers: 0,
    longestKingStreak: 0,
    longestJokerStreak: 0,
    currentKingStreak: 0,
    currentJokerStreak: 0,
  };
}

export function emptyRoleCounts(): RoleCounts {
  return { king: 0, queen: 0, third: 0, joker: 0 };
}
