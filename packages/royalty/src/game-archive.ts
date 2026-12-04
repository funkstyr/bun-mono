import { type } from "arktype";
import type { Type } from "arktype";

import { royaltyCard } from "@projects/room-protocol/royalty";

import { compareCards, dealGame } from "./engine";
import type { Card, GameState, Seat, Title } from "./engine";
import type { GameLog, GameTribute, LoggedMove } from "./room-kind/play-log";

// One finished Game, written once at its end: the deal seed, who sat where,
// the tribute it was dealt after (if any), every move by every Seat (bots
// included) and the titles. Replaying the moves on `archivedDeal(archive)`,
// the seed's deal with the tribute's cards exchanged, reproduces the Game
// exactly.
//
// Version 2 added `tribute`. Version 1 archives were all written before Rooms
// had a tribute, so they read as having none: their Game is the seed's deal.

export const GAME_ARCHIVE_VERSION = 2;

export type ArchivedMove = Omit<LoggedMove, "decisionMs" | "cardsLeftAfter">;

type ArchiveBody = {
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

export type GameArchive =
  | (ArchiveBody & { version: 1 })
  | (ArchiveBody & { version: typeof GAME_ARCHIVE_VERSION; tribute: GameTribute | null });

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
    tribute: log.tribute,
  };
}

// The hands the archived Game started from: its seed's deal, with the King's
// and then the Queen's tribute exchange applied, as the engine's
// `finalizeTribute` applies them.
export function archivedDeal(archive: GameArchive): GameState {
  const fresh = dealGame(archive.seed, archive.opener);
  const tribute = archive.version === 1 ? null : archive.tribute;

  if (tribute === null) {
    return fresh;
  }

  const hands = fresh.players.map((player) => [...player.hand]);

  for (const { asker, target, received, returned } of [tribute.king, tribute.queen]) {
    moveCards(hands, received, target, asker);
    moveCards(hands, returned, asker, target);
  }

  const [a = [], b = [], c = [], d = []] = hands.map((hand) => hand.toSorted(compareCards));

  return {
    ...fresh,
    players: [
      { hand: a, finishedAt: null },
      { hand: b, finishedAt: null },
      { hand: c, finishedAt: null },
      { hand: d, finishedAt: null },
    ],
  };
}

function moveCards(
  hands: Array<Array<Card>>,
  cards: ReadonlyArray<Card>,
  from: Seat,
  to: Seat,
): void {
  for (const card of cards) {
    const giver = hands[from] ?? [];
    const at = giver.findIndex((held) => held.rank === card.rank && held.suit === card.suit);

    if (at !== -1) {
      giver.splice(at, 1);
      hands[to]?.push(card);
    }
  }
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

const exchange = type({
  asker: seat,
  target: seat,
  received: royaltyCard.array(),
  returned: royaltyCard.array(),
});

const archiveBody = type({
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

// Validates an archive read back from storage (readers never trust the file),
// of either version.
export const gameArchive: Type<GameArchive> = archiveBody.and({ version: "1" }).or(
  archiveBody.and({
    version: "2",
    tribute: type({ king: exchange, queen: exchange }).or("null"),
  }),
);
