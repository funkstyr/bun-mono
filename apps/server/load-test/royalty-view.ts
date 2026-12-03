// A load-test player's view of a Royalty Table, and the moves it makes from it.
// The engine's strategies read only the mover's own hand, opponents' card
// counts, who has finished, the trick and the play log: all on the Table the
// player is sent, so a player never sees another hand.
import { decide } from "@projects/royalty/bot";
import type { Card, GameState, PlayerState, Seat } from "@projects/royalty/engine";

import { chance } from "./choices";
import type { Rng } from "./choices";
import type { HumansRange } from "./options";
import type { RoyaltySnapshot } from "./room-socket";

export type Strategy = "easy" | "hard";

export type RoyaltyIntent =
  | { kind: "royalty.play_hand"; payload: { cards: Array<Card> } }
  | { kind: "royalty.pass"; payload: Record<string, never> };

export type ExpectedRejection = "cannot_pass_lead" | "illegal_move" | "illegal_hand";

// A move the server must refuse, and every reason it may give.
export type IllegalIntent = { intent: RoyaltyIntent; expected: ReadonlyArray<ExpectedRejection> };

// Stands in for each card an opponent holds; only the count is real.
const HIDDEN: Card = { rank: 3, suit: "C" };

const RANKS: ReadonlyArray<Card["rank"]> = [3, 4, 5, 6, 7, 8, 9, 10, "J", "Q", "K", "A", "2"];
const SUITS: ReadonlyArray<Card["suit"]> = ["C", "S", "D", "H"];

// Bots and other people between this player's turns: four slow turns and slack.
const TURN_WAIT_FLOOR_MS = 30_000;
const TURN_WAIT_SLACK_MS = 15_000;
const TURNS_TO_WAIT = 8;

export function myTurn(snap: RoyaltySnapshot): boolean {
  return (
    snap.phase === "playing" &&
    snap.mySeat !== null &&
    snap.turn === snap.mySeat &&
    snap.myHand !== null &&
    snap.myHand.length > 0
  );
}

export function gameStateFromTable(snap: RoyaltySnapshot): GameState | null {
  const { mySeat, myHand, turn } = snap;

  if (!myTurn(snap) || mySeat === null || myHand === null || turn === null) {
    return null;
  }

  const order = finishingOrder(snap);

  const player = (seat: Seat): PlayerState => {
    const view = snap.seats[seat];
    const at = order.indexOf(seat);

    return {
      hand: seat === mySeat ? myHand : Array.from({ length: view?.cardCount ?? 0 }, () => HIDDEN),
      finishedAt: at === -1 ? null : at,
    };
  };

  return {
    players: [player(0), player(1), player(2), player(3)],
    turn,
    trick: {
      top: snap.top,
      lastPlayer: snap.lastPlayer,
      passedThisTrick: new Set(snap.seats.filter((s) => s.passed).map((s) => s.seat)),
    },
    finishingOrder: order,
    log: snap.log,
  };
}

export function chooseMove(snap: RoyaltySnapshot, strategy: Strategy): RoyaltyIntent | null {
  const state = gameStateFromTable(snap);

  if (state === null) {
    return null;
  }

  const action = decide({ phase: "play", strategy, state, seat: state.turn });

  if (action.kind === "play") {
    return { kind: "royalty.play_hand", payload: { cards: [...action.hand.cards] } };
  }

  return { kind: "royalty.pass", payload: {} };
}

export function illegalIntent(snap: RoyaltySnapshot, rng: Rng): IllegalIntent {
  if (snap.top === null) {
    return { intent: { kind: "royalty.pass", payload: {} }, expected: ["cannot_pass_lead"] };
  }

  const mine = snap.myHand ?? [];

  const notHeld = RANKS.flatMap((rank) => SUITS.map((suit) => ({ rank, suit }))).filter(
    (card) => !mine.some((c) => c.rank === card.rank && c.suit === card.suit),
  );

  const card = notHeld[Math.floor(rng() * notHeld.length)] ?? HIDDEN;

  return {
    intent: { kind: "royalty.play_hand", payload: { cards: [card] } },
    expected: ["illegal_move", "illegal_hand"],
  };
}

export function turnWaitMs(thinkMs: number): number {
  return Math.max(TURN_WAIT_FLOOR_MS, thinkMs * TURNS_TO_WAIT + TURN_WAIT_SLACK_MS);
}

export function pickHumans(rng: Rng, range: HumansRange): number {
  return range.min + Math.floor(rng() * (range.max - range.min + 1));
}

export function pickStrategy(rng: Rng): Strategy {
  return chance(rng, 0.5) ? "hard" : "easy";
}

// Finished Seats in the order they went out: each one's last play emptied its hand.
function finishingOrder(snap: RoyaltySnapshot): Array<Seat> {
  const lastPlay = new Map<Seat, number>();

  snap.log.forEach((entry, index) => {
    if (entry.action === "play") {
      lastPlay.set(entry.seat, index);
    }
  });

  return snap.seats
    .filter((s) => s.finished)
    .map((s) => s.seat)
    .toSorted((a, b) => (lastPlay.get(a) ?? 0) - (lastPlay.get(b) ?? 0));
}
