import type { GameSignal, RoomSignal } from "@projects/room-protocol/room-kind";
import { ALL_SEATS, finalTitles } from "@projects/royalty/engine";
import type { GameState, HandType, Seat, Title } from "@projects/royalty/engine";

import { buildGameArchive } from "./royalty-archive";
import type { GameArchive } from "./royalty-archive";
import type { DealtSlot, GameLog } from "./royalty-play-log";
import type { RoyaltyState } from "./royalty-types";

// What a Royalty step tells analytics: a pure diff of the play log before and
// after the step. Only `handle` calls it, so a rehydrate never re-reports.

type StrategyName = Extract<DealtSlot, { kind: "bot" }>["strategy"];

export type RoyaltySignal =
  | {
      kind: "royalty.seat_dealt";
      seat: Seat;
      playerId: string;
      gameNumber: number;
      humanSeats: number;
    }
  | {
      kind: "royalty.move";
      seat: Seat;
      playerId: string;
      action: "play" | "pass";
      handType: HandType | null;
      cardCount: number;
      phase: "lead" | "beat";
      cardsLeftAfter: number;
      decisionMs: number;
      gameNumber: number;
      moveIndex: number;
      humanSeats: number;
    }
  | {
      kind: "royalty.seat_vacated";
      seat: Seat;
      playerId: string;
      gameNumber: number;
      moveIndex: number;
      cardsLeft: number;
    }
  | {
      kind: "royalty.seat_result";
      seat: Seat;
      occupant: "human" | "bot";
      finishedBy: "human" | "bot";
      playerId: string | null;
      strategy: StrategyName | null;
      title: Title;
      moves: number;
      passes: number;
      gameNumber: number;
      durationMs: number;
      humanSeats: number;
    }
  | { kind: "royalty.game_archived"; archive: GameArchive };

// Every signal a Royalty step reports: the shared game lifecycle plus its own.
export type RoyaltyStepSignal = GameSignal | RoyaltySignal;

const ROYALTY_SIGNAL_KINDS: ReadonlySet<string> = new Set<RoyaltySignal["kind"]>([
  "royalty.seat_dealt",
  "royalty.move",
  "royalty.seat_vacated",
  "royalty.seat_result",
  "royalty.game_archived",
]);

// For hosts and sinks that get every kind's signals: is this one Royalty's?
export function isRoyaltySignal(signal: RoomSignal): signal is RoyaltySignal {
  return ROYALTY_SIGNAL_KINDS.has(signal.kind);
}

export function royaltySignals(
  before: RoyaltyState,
  after: RoyaltyState,
): Array<RoyaltyStepSignal> {
  const next = after.playLog.game;

  if (next === null) {
    return [];
  }

  const prev = before.playLog.game;
  const fresh = prev === null || prev.gameNumber !== next.gameNumber;
  const signals: Array<RoyaltyStepSignal> = fresh ? dealtSignals(next) : [];

  signals.push(
    ...moveSignals(next, fresh ? 0 : prev.moves.length),
    ...vacateSignals(next, fresh ? 0 : prev.vacates.length),
  );

  const titles = decided(before.game, after.game);

  if (titles !== null) {
    signals.push(...endSignals(next, titles));
  }

  return signals;
}

function humanSeats(log: GameLog): number {
  return log.dealt.filter((slot) => slot.kind === "human").length;
}

function dealtSignals(log: GameLog): Array<RoyaltyStepSignal> {
  const signals: Array<RoyaltyStepSignal> = [{ kind: "game_started" }];

  for (const seat of ALL_SEATS) {
    const slot = log.dealt[seat];

    if (slot.kind === "human") {
      signals.push({
        kind: "royalty.seat_dealt",
        seat,
        playerId: slot.playerId,
        gameNumber: log.gameNumber,
        humanSeats: humanSeats(log),
      });
    }
  }

  return signals;
}

function moveSignals(log: GameLog, from: number): Array<RoyaltyStepSignal> {
  const signals: Array<RoyaltyStepSignal> = [];

  log.moves.forEach((move, moveIndex) => {
    const slot = log.dealt[move.seat];

    if (moveIndex < from || move.by !== "human" || slot.kind !== "human") {
      return;
    }

    signals.push({
      kind: "royalty.move",
      seat: move.seat,
      playerId: slot.playerId,
      action: move.action,
      handType: move.handType,
      cardCount: move.cards.length,
      phase: move.phase,
      cardsLeftAfter: move.cardsLeftAfter,
      decisionMs: move.decisionMs,
      gameNumber: log.gameNumber,
      moveIndex,
      humanSeats: humanSeats(log),
    });
  });

  return signals;
}

function vacateSignals(log: GameLog, from: number): Array<RoyaltyStepSignal> {
  return log.vacates.slice(from).map((vacate) => ({
    kind: "royalty.seat_vacated",
    seat: vacate.seat,
    playerId: vacate.playerId,
    gameNumber: log.gameNumber,
    moveIndex: vacate.moveIndex,
    cardsLeft: vacate.cardsLeft,
  }));
}

// The titles when this step's move decided the Game; null otherwise.
function decided(before: GameState | null, after: GameState | null): Record<Seat, Title> | null {
  if (after === null || after === before) {
    return null;
  }

  const titles = finalTitles(after);

  return titles !== null && (before === null || finalTitles(before) === null) ? titles : null;
}

function endSignals(log: GameLog, titles: Record<Seat, Title>): Array<RoyaltyStepSignal> {
  const endedAt = log.moves.at(-1)?.ts ?? log.startedAt;
  const durationMs = endedAt - log.startedAt;

  const finished: GameSignal = {
    kind: "game_finished",
    outcome: "decided",
    moves: log.moves.length,
    durationMs,
  };

  // A Game nobody was dealt into (bots playing on for a Spectator) says
  // nothing about how people play: count it, but record no Seats or archive.
  if (humanSeats(log) === 0) {
    return [finished];
  }

  const results: Array<RoyaltyStepSignal> = ALL_SEATS.map((seat) => {
    const slot = log.dealt[seat];
    const by = slot.kind;
    const own = log.moves.filter((move) => move.seat === seat && move.by === by);
    const left = log.vacates.some((vacate) => vacate.seat === seat);

    return {
      kind: "royalty.seat_result",
      seat,
      occupant: slot.kind,
      finishedBy: slot.kind === "human" && left ? "bot" : slot.kind,
      playerId: slot.kind === "human" ? slot.playerId : null,
      strategy: slot.kind === "bot" ? slot.strategy : null,
      title: titles[seat],
      moves: own.length,
      passes: own.filter((move) => move.action === "pass").length,
      gameNumber: log.gameNumber,
      durationMs,
      humanSeats: humanSeats(log),
    };
  });

  return [
    ...results,
    finished,
    { kind: "royalty.game_archived", archive: buildGameArchive(log, titles, endedAt) },
  ];
}
