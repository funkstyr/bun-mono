import type { Seat, Title } from "./engine";
import type { LifetimeBlob, RoleCounts } from "./lifetime";
import type { SessionBlob, SessionSummary } from "./storage";

export type GameOverResult = { lifetime: LifetimeBlob; sessionRoleCounts: RoleCounts };

export function scoreGameOver(
  lifetime: LifetimeBlob,
  sessionRoleCounts: RoleCounts,
  humanSeat: Seat,
  titles: Record<Seat, Title>,
): GameOverResult {
  const title = titles[humanSeat];

  const nextSessionCounts: RoleCounts = {
    king: sessionRoleCounts.king + (title === "king" ? 1 : 0),
    queen: sessionRoleCounts.queen + (title === "queen" ? 1 : 0),
    third: sessionRoleCounts.third + (title === "third" ? 1 : 0),
    joker: sessionRoleCounts.joker + (title === "joker" ? 1 : 0),
  };

  const nextKingStreak = title === "king" ? lifetime.currentKingStreak + 1 : 0;
  const nextJokerStreak = title === "joker" ? lifetime.currentJokerStreak + 1 : 0;

  return {
    sessionRoleCounts: nextSessionCounts,
    lifetime: {
      gamesPlayed: lifetime.gamesPlayed + 1,
      kings: lifetime.kings + (title === "king" ? 1 : 0),
      queens: lifetime.queens + (title === "queen" ? 1 : 0),
      thirds: lifetime.thirds + (title === "third" ? 1 : 0),
      jokers: lifetime.jokers + (title === "joker" ? 1 : 0),
      currentKingStreak: nextKingStreak,
      currentJokerStreak: nextJokerStreak,
      longestKingStreak: Math.max(lifetime.longestKingStreak, nextKingStreak),
      longestJokerStreak: Math.max(lifetime.longestJokerStreak, nextJokerStreak),
    },
  };
}

export function summarizeSession(session: SessionBlob): SessionSummary {
  return {
    gamesPlayed: session.gameCount,
    roleCounts: session.sessionRoleCounts,
  };
}
