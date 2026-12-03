import { type } from "arktype";

import { gameArchive } from "@projects/room-server/royalty-archive";
import type { ArchivedMove, GameArchive } from "@projects/room-server/royalty-archive";

// One archive file's text: a half-written or foreign file is null, never a throw.
const archiveFile = type("string.json.parse").pipe(gameArchive);

export function readArchive(text: string): GameArchive | null {
  const parsed = archiveFile(text);

  return parsed instanceof type.errors ? null : parsed;
}

// Who played and how, across a set of Game archives: per occupant ("human",
// or "bot:<strategy>"), moves, pass rate, Hand types and titles.

type DealtBot = Extract<GameArchive["seating"][number], { kind: "bot" }>;

type HandType = NonNullable<ArchivedMove["handType"]>;

type Title = GameArchive["titles"][0];

type OccupantKey = "human" | `bot:${DealtBot["strategy"]}`;

type OccupantSummary = {
  moves: number;
  passRate: number;
  handTypes: Partial<Record<HandType, number>>;
  titles: Partial<Record<Title, number>>;
};

export type ArchiveSummary = {
  games: number;
  byOccupant: Partial<Record<OccupantKey, OccupantSummary>>;
  medianMoves: number;
  medianDurationMs: number;
};

// A Seat a person leaves goes to the Room's bot, which is always "hard".
const ROOM_BOT: OccupantKey = "bot:hard";

type Tally = {
  moves: number;
  passes: number;
  handTypes: OccupantSummary["handTypes"];
  titles: OccupantSummary["titles"];
};

export function summarizeArchives(archives: ReadonlyArray<GameArchive>): ArchiveSummary {
  const tallies = new Map<OccupantKey, Tally>();

  const tally = (key: OccupantKey): Tally => {
    const found = tallies.get(key) ?? { moves: 0, passes: 0, handTypes: {}, titles: {} };

    tallies.set(key, found);

    return found;
  };

  for (const game of archives) {
    for (const move of game.moves) {
      const entry = tally(moverOf(game, move));

      entry.moves += 1;

      if (move.action === "pass" || move.handType === null) {
        entry.passes += 1;
      } else {
        entry.handTypes[move.handType] = (entry.handTypes[move.handType] ?? 0) + 1;
      }
    }

    for (const seat of [0, 1, 2, 3] as const) {
      const left = game.vacates.some((vacate) => vacate.seat === seat);

      // A hand someone else finished belongs to neither of them.
      if (left) {
        continue;
      }

      const title = game.titles[seat];
      const entry = tally(dealtKey(game, seat));

      entry.titles[title] = (entry.titles[title] ?? 0) + 1;
    }
  }

  const byOccupant: ArchiveSummary["byOccupant"] = {};

  for (const [key, entry] of tallies) {
    byOccupant[key] = {
      moves: entry.moves,
      passRate: entry.moves === 0 ? 0 : entry.passes / entry.moves,
      handTypes: entry.handTypes,
      titles: entry.titles,
    };
  }

  return {
    games: archives.length,
    byOccupant,
    medianMoves: median(archives.map((game) => game.moves.length)),
    medianDurationMs: median(archives.map((game) => game.endedAt - game.startedAt)),
  };
}

function dealtKey(game: GameArchive, seat: 0 | 1 | 2 | 3): OccupantKey {
  const slot = game.seating[seat];

  return slot.kind === "human" ? "human" : `bot:${slot.strategy}`;
}

function moverOf(game: GameArchive, move: ArchivedMove): OccupantKey {
  if (move.by === "human") {
    return "human";
  }

  return game.seating[move.seat].kind === "human" ? ROOM_BOT : dealtKey(game, move.seat);
}

function median(values: ReadonlyArray<number>): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  if (sorted.length === 0) {
    return 0;
  }

  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}
