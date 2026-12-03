import type { KnownEvent } from "@projects/room-protocol/kinds";
import { ALL_SEATS, gameIsOver } from "@projects/royalty/engine";
import type { Card, GameState, HandType, Seat } from "@projects/royalty/engine";
import type { Occupancy, Slot } from "@projects/royalty/seat-occupancy";

// What happened in the current Game, for analytics and the Game archive. One
// fold builds it from events, used both by live handling and by rehydrate,
// so a rebuilt Room has exactly the log it had before it slept.

type StrategyName = Extract<Slot, { kind: "bot" }>["strategy"];

export type DealtSlot =
  | { kind: "human"; playerId: string }
  | { kind: "bot"; strategy: StrategyName };

export type LoggedMove = {
  seat: Seat;
  by: "human" | "bot";
  action: "play" | "pass";
  cards: ReadonlyArray<Card>;
  handType: HandType | null;
  phase: "lead" | "beat";
  ts: number;
  decisionMs: number;
  cardsLeftAfter: number;
};

export type LoggedVacate = {
  seat: Seat;
  playerId: string;
  moveIndex: number;
  cardsLeft: number;
  ts: number;
};

export type GameLog = {
  gameNumber: number;
  seed: number;
  opener: Seat;
  startedAt: number;
  dealt: readonly [DealtSlot, DealtSlot, DealtSlot, DealtSlot];
  moves: ReadonlyArray<LoggedMove>;
  vacates: ReadonlyArray<LoggedVacate>;
};

export type PlayLog = { seating: Occupancy; game: GameLog | null };

export function emptyPlayLog(seating: Occupancy): PlayLog {
  return { seating, game: null };
}

// `gameBefore` is the engine state before the event was applied (null if none).
export function foldPlayLog(
  log: PlayLog,
  event: KnownEvent,
  gameBefore: GameState | null,
): PlayLog {
  switch (event.kind) {
    case "royalty.seat_changed": {
      const [a, b, c, d] = event.payload.occupancy;

      if (a === undefined || b === undefined || c === undefined || d === undefined) {
        return log;
      }

      return seatChanged(log, [a, b, c, d], event.ts, gameBefore);
    }

    case "royalty.game_started": {
      const { gameNumber, opener, seed } = event.payload;

      if (seed === undefined) {
        return log;
      }

      const [a, b, c, d] = log.seating;
      const dealt = [dealtSlot(a), dealtSlot(b), dealtSlot(c), dealtSlot(d)] as const;

      return {
        ...log,
        game: { gameNumber, seed, opener, startedAt: event.ts, dealt, moves: [], vacates: [] },
      };
    }

    case "royalty.hand_played":
      return moved(log, event.payload.seat, event.payload.hand.cards, event, gameBefore);
    case "royalty.passed":
      return moved(log, event.payload.seat, [], event, gameBefore);
    default:
      return log;
  }
}

function dealtSlot(slot: Slot): DealtSlot {
  return slot.kind === "human"
    ? { kind: "human", playerId: slot.userId }
    : { kind: "bot", strategy: slot.strategy };
}

function seatChanged(
  log: PlayLog,
  occupancy: Occupancy,
  ts: number,
  gameBefore: GameState | null,
): PlayLog {
  const game = log.game;

  if (game === null || gameBefore === null || gameIsOver(gameBefore)) {
    return { ...log, seating: occupancy };
  }

  const vacates = [...game.vacates];

  for (const seat of ALL_SEATS) {
    const was = log.seating[seat];

    if (was.kind === "human" && occupancy[seat].kind === "bot") {
      vacates.push({
        seat,
        playerId: was.userId,
        moveIndex: game.moves.length,
        cardsLeft: gameBefore.players[seat].hand.length,
        ts,
      });
    }
  }

  return { seating: occupancy, game: { ...game, vacates } };
}

function moved(
  log: PlayLog,
  seat: Seat,
  cards: ReadonlyArray<Card>,
  event: KnownEvent,
  gameBefore: GameState | null,
): PlayLog {
  const game = log.game;

  if (game === null || gameBefore === null) {
    return log;
  }

  const last = game.moves.at(-1);

  const move: LoggedMove = {
    seat,
    by: event.from === null ? "bot" : "human",
    action: event.kind === "royalty.passed" ? "pass" : "play",
    cards: cards.map((card) => ({ ...card })),
    handType: event.kind === "royalty.hand_played" ? event.payload.hand.type : null,
    phase: gameBefore.trick.top === null ? "lead" : "beat",
    ts: event.ts,
    decisionMs: event.ts - (last?.ts ?? game.startedAt),
    cardsLeftAfter: gameBefore.players[seat].hand.length - cards.length,
  };

  return { ...log, game: { ...game, moves: [...game.moves, move] } };
}
