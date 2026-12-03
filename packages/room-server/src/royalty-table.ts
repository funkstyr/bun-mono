import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";
import { ALL_SEATS, finalTitles, gameIsOver } from "@projects/royalty/engine";
import type { Card, GameState, Hand, LogEntry } from "@projects/royalty/engine";
import { findHumanSeat, protectedGames } from "@projects/royalty/seat-occupancy";

import type { RoyaltyState } from "./royalty-types";

type WireHand = NonNullable<StateSnapshotPayload["top"]>;

// The Table one recipient sees. Every seat shows its card count; card
// contents appear only in `myHand`, for the recipient's own seat. An
// anonymous Spectator (null) or a Member without a seat gets no cards.
export function royaltyTable(
  state: RoyaltyState,
  viewerUserId: string | null,
): StateSnapshotPayload {
  const { game, occupancy, gameNumber } = state;
  const mySeat = viewerUserId === null ? null : findHumanSeat(occupancy, viewerUserId);
  const queueIndex = viewerUserId === null ? -1 : state.queue.indexOf(viewerUserId);

  // The Game a Joker finish would count for: this one, or the next deal's.
  const countingGame = game !== null && !gameIsOver(game) ? gameNumber : gameNumber + 1;

  const seats = ALL_SEATS.map((seat) => ({
    seat,
    occupant: occupancy[seat],
    protectedGames: protectedGames(occupancy[seat], countingGame),
    cardCount: game?.players[seat].hand.length ?? 0,
    finished: game?.players[seat].finishedAt !== null && game !== null,
    passed: game?.trick.passedThisTrick.has(seat) ?? false,
  }));

  return {
    phase: phaseOf(game),
    gameNumber,
    turn: game === null || gameIsOver(game) ? null : game.turn,
    seats,
    top: game?.trick.top ? wireHand(game.trick.top) : null,
    lastPlayer: game?.trick.lastPlayer ?? null,
    log: game?.log.map(wireLogEntry) ?? [],
    titles: game === null ? null : finalTitles(game),
    mySeat,
    myHand: game === null || mySeat === null ? null : copyCards(game.players[mySeat].hand),
    queued: queueIndex >= 0,
    waiting: state.queue.length,
    queuePosition: queueIndex >= 0 ? queueIndex + 1 : null,
    rotation: rotationFor(state, viewerUserId),
  };
}

// This Game's Rotation from where the viewer stands; null in any other Game.
function rotationFor(
  { rotation, gameNumber }: RoyaltyState,
  viewerUserId: string | null,
): NonNullable<StateSnapshotPayload["rotation"]> | null {
  if (rotation === null || rotation.gameNumber !== gameNumber) {
    return null;
  }

  const viewer =
    viewerUserId === rotation.in ? "in" : viewerUserId === rotation.out ? "out" : "other";

  return { seat: rotation.seat, viewer };
}

function phaseOf(game: GameState | null): StateSnapshotPayload["phase"] {
  if (game === null) {
    return "waiting";
  }

  return gameIsOver(game) ? "between_games" : "playing";
}

function wireLogEntry(entry: LogEntry): StateSnapshotPayload["log"][number] {
  if (entry.action === "pass") {
    return { tick: entry.tick, seat: entry.seat, action: "pass" };
  }

  return { tick: entry.tick, seat: entry.seat, action: "play", hand: wireHand(entry.hand) };
}

function wireHand(hand: Hand): WireHand {
  return { type: hand.type, cards: copyCards(hand.cards) };
}

function copyCards(cards: ReadonlyArray<Card>): Array<Card> {
  return cards.map((card) => ({ ...card }));
}
