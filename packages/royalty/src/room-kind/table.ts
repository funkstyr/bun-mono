import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import {
  ALL_SEATS,
  finalizeTribute,
  finalTitles,
  gameIsOver,
  KING_ASK_CAP,
  QUEEN_ASK_CAP,
} from "../engine";
import type { Card, GameState, Hand, LogEntry } from "../engine";
import { findHumanSeat, protectedGames, rotationViewer } from "../seat-occupancy";
import { currentRoleAndTribute } from "../tribute/tribute-bundle";
import { summaryFor } from "./session-tally";
import type { RoomTribute, RoyaltyState } from "./types";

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

  const table: StateSnapshotPayload = {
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
    tribute: null,
    host: viewerUserId !== null && viewerUserId === state.host,
    closed: state.closed ? summaryFor(state.session, viewerUserId) : null,
    nextRoom: state.nextRoom,
  };

  return game === null || state.tribute === null ? table : inTribute(table, game, state.tribute);
}

// The Table while a tribute runs: every Seat's cards for the next Game as
// the tribute has left them so far, and the tribute's public progress.
function inTribute(
  table: StateSnapshotPayload,
  game: GameState,
  tribute: RoomTribute,
): StateSnapshotPayload {
  const { bundle, attempts } = tribute;
  const active = currentRoleAndTribute(bundle);

  if (active === null) {
    return table;
  }

  const hands = finalizeTribute(game, bundle.king, bundle.queen, bundle.freshSeed).players;
  const { role, tribute: current } = active;
  const askCap = role === "king" ? KING_ASK_CAP : QUEEN_ASK_CAP;

  return {
    ...table,
    phase: "tribute",
    turn: null,
    top: null,
    lastPlayer: null,
    log: [],
    seats: table.seats.map((seat) => ({
      ...seat,
      cardCount: hands[seat.seat].hand.length,
      finished: false,
      passed: false,
    })),
    myHand: table.mySeat === null ? null : copyCards(hands[table.mySeat].hand),
    tribute: {
      role,
      whoseAsk: current.asker,
      target: current.target,
      step: current.phase,
      asksUsed: askCap - current.capRemaining,
      askCap,
      cardsToReceive: current.cardsToReceive,
      returnsRemaining: current.returnsRemaining,
      previousAttempts: attempts
        .filter((attempt) => attempt.role === role)
        .map(({ card, hit }) => ({ rank: card.rank, suit: card.suit, hit })),
    },
  };
}

// This Game's Rotation from where the viewer stands; null in any other Game.
function rotationFor(
  { rotation, gameNumber, tribute }: RoyaltyState,
  viewerUserId: string | null,
): NonNullable<StateSnapshotPayload["rotation"]> | null {
  // A tribute belongs to the Game it deals, so the Rotation shows from there.
  const shownGame = tribute === null ? gameNumber : gameNumber + 1;

  if (rotation === null || rotation.gameNumber !== shownGame) {
    return null;
  }

  return { seat: rotation.seat, viewer: rotationViewer(rotation, viewerUserId) };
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
