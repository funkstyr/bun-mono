import { type } from "arktype";

// Wire shapes for the `royalty` Room kind. They mirror the pure engine's
// types in `@projects/royalty/engine` (Card, Hand, Seat, Title) structurally,
// so the server can hand engine values straight to these schemas.

const seat = type("0 | 1 | 2 | 3");

export const royaltyCard = type({
  rank: "3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 'J' | 'Q' | 'K' | 'A' | '2'",
  suit: "'C' | 'S' | 'D' | 'H'",
});

export type RoyaltyCard = typeof royaltyCard.infer;

const royaltyHand = type({
  type: "'single' | 'pair' | 'triple' | 'bomb' | 'straight' | 'doubles-straight'",
  cards: royaltyCard.array().atLeastLength(1),
});

const title = type("'king' | 'queen' | 'third' | 'joker'");

const titles = type({ "0": title, "1": title, "2": title, "3": title });

// Synthetic intent the server's bot driver feeds into the Room actor. Never
// accepted from a client (see `systemOnlyIntent` in `kinds.ts`). `deal`
// carries the shuffle seed so the reducer stays pure.
export const botTickPayload = type({ action: "'deal'", seed: "number.integer" })
  .or({ action: "'play'", seat, cards: royaltyCard.array().atLeastLength(1) })
  .or({ action: "'pass'", seat });

export type BotTickPayload = typeof botTickPayload.infer;

// `seed` is server-only: it deals every hand, so the actor strips it before
// the event leaves the server. The durable copy keeps it for rehydration.
export const gameStartedPayload = type({
  gameNumber: "number.integer >= 1",
  opener: seat,
  "seed?": "number.integer",
});

export type GameStartedPayload = typeof gameStartedPayload.infer;

export const handPlayedPayload = type({ seat, hand: royaltyHand });

export type HandPlayedPayload = typeof handPlayedPayload.infer;

export const passedPayload = type({ seat });

export type PassedPayload = typeof passedPayload.infer;

export const gameEndedPayload = type({ gameNumber: "number.integer >= 1", titles });

export type GameEndedPayload = typeof gameEndedPayload.infer;

const occupant = type({ kind: "'bot'", strategy: "'easy' | 'hard'" }).or({
  kind: "'human'",
  userId: "string >= 1",
});

const seatView = type({
  seat,
  occupant,
  cardCount: "number.integer >= 0",
  finished: "boolean",
  passed: "boolean",
});

const logEntry = type({
  tick: "number.integer >= 0",
  seat,
  action: "'play'",
  hand: royaltyHand,
}).or({
  tick: "number.integer >= 0",
  seat,
  action: "'pass'",
});

// The Table as one recipient sees it: card counts for every seat, but card
// contents only in `myHand`, and only for the recipient's own seat.
export const stateSnapshotPayload = type({
  phase: "'waiting' | 'playing' | 'between_games'",
  gameNumber: "number.integer >= 0",
  turn: seat.or("null"),
  seats: seatView.array().exactlyLength(4),
  top: royaltyHand.or("null"),
  lastPlayer: seat.or("null"),
  log: logEntry.array(),
  titles: titles.or("null"),
  mySeat: seat.or("null"),
  myHand: royaltyCard.array().or("null"),
});

export type StateSnapshotPayload = typeof stateSnapshotPayload.infer;
