import type { SessionTally } from "@projects/room-protocol/royalty";

import { ALL_SEATS } from "../engine";
import type { Title } from "../engine";
import type { Occupancy } from "../seat-occupancy";

export type { SessionTally };

type RoleCounts = Record<Title, number>;

// What the session summary shows one viewer: the Games they finished in a
// Seat in this Room, and the titles they finished with.
export type SessionSummary = { gamesPlayed: number; roleCounts: RoleCounts };

export const EMPTY_TALLY: SessionTally = { games: 0, players: [] };

// The tally after one more finished Game: a title for each Player who held a
// Seat at its end. Bots aren't counted; they have no summary to show.
export function tallyGame(
  tally: SessionTally,
  occupancy: Occupancy,
  titles: Readonly<Record<0 | 1 | 2 | 3, Title>>,
): SessionTally {
  let players = tally.players;

  for (const seat of ALL_SEATS) {
    const slot = occupancy[seat];

    if (slot.kind === "human") {
      players = withTitle(players, slot.userId, titles[seat]);
    }
  }

  return { games: tally.games + 1, players };
}

function withTitle(
  players: SessionTally["players"],
  userId: string,
  title: Title,
): SessionTally["players"] {
  const index = players.findIndex((p) => p.userId === userId);
  const mine = players[index] ?? { userId, king: 0, queen: 0, third: 0, joker: 0 };
  const counted = { ...mine, [title]: mine[title] + 1 };

  return index === -1 ? [...players, counted] : players.with(index, counted);
}

// One viewer's summary; all zeros for anyone with no finished Game here
// (an anonymous Spectator is null).
export function summaryFor(tally: SessionTally, userId: string | null): SessionSummary {
  const mine = tally.players.find((p) => p.userId === userId);

  const roleCounts = {
    king: mine?.king ?? 0,
    queen: mine?.queen ?? 0,
    third: mine?.third ?? 0,
    joker: mine?.joker ?? 0,
  };

  const { king, queen, third, joker } = roleCounts;

  return { gamesPlayed: king + queen + third + joker, roleCounts };
}
