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

// A human Seat carries the Game it was first dealt into; optional so a
// seating from an older host still parses.
const occupant = type({ kind: "'bot'", strategy: "'easy' | 'hard'" }).or({
  kind: "'human'",
  userId: "string >= 1",
  "seatedAtGame?": "number.integer >= 1",
});

// Player intents. The sender's Seat is never on the wire: the Room looks it
// up from who sent the intent, so a Player can only ever act for themselves.

// Take a bot's Seat: at once between Games, else join the queue (also when
// every Seat is human); refused with `queue_full` once it holds its cap.
export const claimSeatPayload = type({});

export type ClaimSeatPayload = typeof claimSeatPayload.infer;

// Give the Seat (or the queue spot) back; a bot plays the Seat from here.
export const releaseSeatPayload = type({});

export type ReleaseSeatPayload = typeof releaseSeatPayload.infer;

// Deal the Room's first Game. Rooms open in a lobby so friends can sit first.
export const startPayload = type({});

export type StartPayload = typeof startPayload.infer;

// The cards only: the Room classifies them into a Hand itself.
export const playHandPayload = type({
  cards: royaltyCard.array().atLeastLength(1).atMostLength(13),
});

export type PlayHandPayload = typeof playHandPayload.infer;

export const passPayload = type({});

export type PassPayload = typeof passPayload.infer;

// System-only: the host frees the Seat of a Player who has gone (e.g. their
// last connection closed and didn't come back), so the Game never stalls.
export const vacatePayload = type({ userId: "string >= 1" });

export type VacatePayload = typeof vacatePayload.infer;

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

// Durable: the lobby closed and dealing began. Carries nothing; replay only
// needs to know it happened.
export const startedPayload = type({});

export type StartedPayload = typeof startedPayload.infer;

// Durable: who holds each Seat, and who is queued for the next deal.
// `rotation` is set when the deal rotated the last Game's Joker (`out`) to
// the back of the queue and seated its front (`in`).
export const seatChangedPayload = type({
  occupancy: occupant.array().exactlyLength(4),
  queue: "string[]",
  "rotation?": { seat, out: "string >= 1", in: "string >= 1" },
});

export type SeatChangedPayload = typeof seatChangedPayload.infer;

const seatView = type({
  seat,
  occupant,
  cardCount: "number.integer >= 0",
  finished: "boolean",
  passed: "boolean",
  // Games, from the current one on, whose Joker finish can't rotate this
  // Seat out (0 once it can). Optional for older hosts.
  "protectedGames?": "number.integer >= 0",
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
  // Whether the recipient is queued for a Seat at the next deal, and how many
  // Players are. Optional so a Table from an older host still parses.
  "queued?": "boolean",
  "waiting?": "number.integer >= 0",
  // The recipient's place in the queue, 1 at the front; null when not queued.
  "queuePosition?": "number.integer >= 1 | null",
  // The Rotation at this Game's deal, as this recipient sees it: whether they
  // took the Seat (`in`), gave it up (`out`), or watched (`other`).
  "rotation?": type({ seat, viewer: "'in' | 'out' | 'other'" }).or("null"),
});

export type StateSnapshotPayload = typeof stateSnapshotPayload.infer;
