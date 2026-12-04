import { type } from "arktype";
import type { Type } from "arktype";

import { royaltyCard } from "@projects/room-protocol/royalty";

import type { Seat, Title } from "./engine";
import type { GameLog, LoggedMove } from "./room-kind/play-log";

// One finished Game, written once at its end: the deal seed, who sat where,
// every move by every Seat (bots included) and the titles. Replaying the
// moves on `dealGame(seed, opener)` reproduces the Game exactly.

export const GAME_ARCHIVE_VERSION = 1;

export type ArchivedMove = Omit<LoggedMove, "decisionMs" | "cardsLeftAfter">;

export type GameArchive = {
  version: typeof GAME_ARCHIVE_VERSION;
  gameNumber: number;
  seed: number;
  opener: Seat;
  startedAt: number;
  endedAt: number;
  seating: GameLog["dealt"];
  moves: ReadonlyArray<ArchivedMove>;
  vacates: GameLog["vacates"];
  titles: Record<Seat, Title>;
};

export function buildGameArchive(
  log: GameLog,
  titles: Record<Seat, Title>,
  endedAt: number,
): GameArchive {
  return {
    version: GAME_ARCHIVE_VERSION,
    gameNumber: log.gameNumber,
    seed: log.seed,
    opener: log.opener,
    startedAt: log.startedAt,
    endedAt,
    seating: log.dealt,
    moves: log.moves.map(({ decisionMs: _decision, cardsLeftAfter: _left, ...move }) => move),
    vacates: log.vacates,
    titles,
  };
}

// Where a Game's archive is filed, relative to the archive root:
// `YYYY/MM/DD/<slug>-<gameNumber>.json`, by the UTC day it ended. Both hosts
// write this layout (the Bun server under ROYALTY_ARCHIVE_DIR, the
// rooms-worker under its R2 prefix) and `bun analytics:royalty-games` reads it.
export function archivePath(slug: string, archive: GameArchive): string {
  const day = new Date(archive.endedAt).toISOString().slice(0, 10).replaceAll("-", "/");

  return `${day}/${slug}-${archive.gameNumber}.json`;
}

const seat = type("0 | 1 | 2 | 3");
const title = type("'king' | 'queen' | 'third' | 'joker'");

const dealtSlot = type({ kind: "'human'", playerId: "string" }).or({
  kind: "'bot'",
  strategy: "'easy' | 'hard'",
});

const archivedMove = type({
  seat,
  by: "'human' | 'bot'",
  action: "'play' | 'pass'",
  cards: royaltyCard.array(),
  handType: "'single' | 'pair' | 'triple' | 'bomb' | 'straight' | 'doubles-straight' | null",
  phase: "'lead' | 'beat'",
  ts: "number",
});

const vacate = type({
  seat,
  playerId: "string",
  moveIndex: "number.integer >= 0",
  cardsLeft: "number.integer >= 0",
  ts: "number",
});

// Validates an archive read back from storage (readers never trust the file).
export const gameArchive: Type<GameArchive> = type({
  version: "1",
  gameNumber: "number.integer >= 1",
  seed: "number.integer",
  opener: seat,
  startedAt: "number",
  endedAt: "number",
  seating: [dealtSlot, dealtSlot, dealtSlot, dealtSlot],
  moves: archivedMove.array(),
  vacates: vacate.array(),
  titles: { "0": title, "1": title, "2": title, "3": title },
});
