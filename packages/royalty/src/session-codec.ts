import { type } from "arktype";
import type { Type } from "arktype";

import type { GameState, Seat, TrickState } from "./engine";
import type { SessionBlob, TributeBundleBlob } from "./storage";

// A Session as stored: JSON has no Set, so `passedThisTrick` is an array.

type SerializedTrick = Omit<TrickState, "passedThisTrick"> & { passedThisTrick: Array<Seat> };

type SerializedGame = Omit<GameState, "trick"> & { trick: SerializedTrick };

type SerializedTribute = Omit<TributeBundleBlob, "fresh"> & { fresh: SerializedGame };

export type SerializedSession = Omit<SessionBlob, "game" | "tribute"> & {
  game: SerializedGame;
  tribute: SerializedTribute | null;
};

const seat = type("0 | 1 | 2 | 3");

const card = type({
  rank: "3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 'J' | 'Q' | 'K' | 'A' | '2'",
  suit: "'C' | 'S' | 'D' | 'H'",
});

const hand = type({
  type: "'single' | 'pair' | 'triple' | 'bomb' | 'straight' | 'doubles-straight'",
  cards: card.array(),
});

const player = type({ hand: card.array(), finishedAt: "number | null" });

const logEntry = type({ tick: "number", seat, action: "'play'", hand }).or({
  tick: "number",
  seat,
  action: "'pass'",
});

const gameSchema = type({
  players: [player, player, player, player],
  turn: seat,
  trick: { top: hand.or("null"), lastPlayer: seat.or("null"), passedThisTrick: seat.array() },
  finishingOrder: seat.array(),
  log: logEntry.array(),
});

const tribute = type({
  asker: seat,
  target: seat,
  cardsToReceive: "number",
  capRemaining: "number",
  received: card.array(),
  missed: card.array(),
  returned: card.array(),
  phase: "'ask' | 'return'",
  returnsRemaining: "number",
});

const title = type("'king' | 'queen' | 'third' | 'joker'");

const strategy = type("'easy' | 'hard' | null");

const count = type("number.integer >= 0");

// Every field a Session needs to resume. A Session stored before bots had
// Strategies has no `strategies` and fails, as the old reader required.
export const sessionSchema: Type<SerializedSession> = type({
  humanSeat: seat.or("null"),
  seed: "number",
  game: gameSchema,
  tribute: type({ king: tribute, queen: tribute, fresh: gameSchema, freshSeed: "number" }).or(
    "null",
  ),
  titlesFromLastGame: type({ "0": title, "1": title, "2": title, "3": title }).or("null"),
  gameCount: count,
  sessionRoleCounts: { king: count, queen: count, third: count, joker: count },
  strategies: { "0": strategy, "1": strategy, "2": strategy, "3": strategy },
});

function serializeGame(game: GameState): SerializedGame {
  return {
    ...game,
    trick: {
      top: game.trick.top,
      lastPlayer: game.trick.lastPlayer,
      passedThisTrick: Array.from(game.trick.passedThisTrick),
    },
  };
}

function deserializeGame(game: SerializedGame): GameState {
  return {
    ...game,
    trick: {
      top: game.trick.top,
      lastPlayer: game.trick.lastPlayer,
      passedThisTrick: new Set(game.trick.passedThisTrick),
    },
  };
}

export function serializeSession(session: SessionBlob): SerializedSession {
  return {
    ...session,
    game: serializeGame(session.game),
    tribute:
      session.tribute === null
        ? null
        : { ...session.tribute, fresh: serializeGame(session.tribute.fresh) },
  };
}

export function deserializeSession(session: SerializedSession): SessionBlob {
  return {
    ...session,
    game: deserializeGame(session.game),
    tribute:
      session.tribute === null
        ? null
        : { ...session.tribute, fresh: deserializeGame(session.tribute.fresh) },
  };
}
