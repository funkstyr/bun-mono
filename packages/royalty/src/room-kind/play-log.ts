import type { KnownEvent } from "@projects/room-protocol/kinds";

import { ALL_SEATS, gameIsOver } from "../engine";
import type { Card, GameState, HandType, Seat } from "../engine";
import type { Occupancy, Slot } from "../seat-occupancy";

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

type LoggedVacate = {
  seat: Seat;
  playerId: string;
  moveIndex: number;
  cardsLeft: number;
  ts: number;
};

// One asker's side of a tribute: the cards they received from their target
// and the cards they returned.
type TributeExchange = {
  asker: Seat;
  target: Seat;
  received: ReadonlyArray<Card>;
  returned: ReadonlyArray<Card>;
};

// The tribute a Game was dealt after: its seed's hands, with these exchanges
// applied (King's, then Queen's), are the hands the Game started from.
export type GameTribute = { king: TributeExchange; queen: TributeExchange };

type TributeRole = keyof GameTribute;

export type GameLog = {
  gameNumber: number;
  seed: number;
  opener: Seat;
  startedAt: number;
  dealt: readonly [DealtSlot, DealtSlot, DealtSlot, DealtSlot];
  // Null for a Game dealt straight from its seed (the first).
  tribute: GameTribute | null;
  moves: ReadonlyArray<LoggedMove>;
  vacates: ReadonlyArray<LoggedVacate>;
};

// `tribute` is the tribute under way, for the Game it will deal.
export type PlayLog = {
  seating: Occupancy;
  game: GameLog | null;
  tribute: Partial<GameTribute> | null;
};

export function emptyPlayLog(seating: Occupancy): PlayLog {
  return { seating, game: null, tribute: null };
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
      const { gameNumber, opener, seed, afterTribute } = event.payload;

      if (seed === undefined) {
        return log;
      }

      const [a, b, c, d] = log.seating;
      const dealt = [dealtSlot(a), dealtSlot(b), dealtSlot(c), dealtSlot(d)] as const;
      const tribute = afterTribute === true ? completed(log.tribute) : null;

      return {
        ...log,
        tribute: null,
        game: {
          gameNumber,
          seed,
          opener,
          startedAt: event.ts,
          dealt,
          tribute,
          moves: [],
          vacates: [],
        },
      };
    }

    case "royalty.tribute_started":
      return { ...log, tribute: {} };
    case "royalty.tribute_hit": {
      const { role, seat, target, card } = event.payload;

      return exchanged(log, role, seat, target, (x) => ({ ...x, received: [...x.received, card] }));
    }

    case "royalty.tribute_miss": {
      const { role, seat, target } = event.payload;

      return exchanged(log, role, seat, target, (x) => x);
    }

    case "royalty.tribute_returned": {
      const { role, seat, target, cards } = event.payload;

      return exchanged(log, role, seat, target, (x) => ({
        ...x,
        returned: [...x.returned, ...(cards ?? [])],
      }));
    }

    case "royalty.hand_played":
      return moved(log, event.payload.seat, event.payload.hand.cards, event, gameBefore);
    case "royalty.passed":
      return moved(log, event.payload.seat, [], event, gameBefore);
    default:
      return log;
  }
}

// Records one step of `role`'s exchange in the tribute under way.
function exchanged(
  log: PlayLog,
  role: TributeRole,
  asker: Seat,
  target: Seat,
  step: (exchange: TributeExchange) => TributeExchange,
): PlayLog {
  if (log.tribute === null) {
    return log;
  }

  const exchange = log.tribute[role] ?? { asker, target, received: [], returned: [] };

  return { ...log, tribute: { ...log.tribute, [role]: step(exchange) } };
}

function completed(tribute: Partial<GameTribute> | null): GameTribute | null {
  const king = tribute?.king;
  const queen = tribute?.queen;

  return king === undefined || queen === undefined ? null : { king, queen };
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

  return { ...log, seating: occupancy, game: { ...game, vacates } };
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
