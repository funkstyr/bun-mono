import { describe, expect, it } from "vitest";

import { applyPlay, classifyHand, dealGame } from "@projects/royalty/engine";
import type { Card, GameState, Hand, Seat } from "@projects/royalty/engine";

import { seededRng } from "./choices";
import type { RoyaltySnapshot } from "./room-socket";
import {
  chooseMove,
  gameStateFromTable,
  illegalIntent,
  myTurn,
  pickHumans,
  turnWaitMs,
} from "./royalty-view";
import type { RoyaltyIntent } from "./royalty-view";

const SEATS: ReadonlyArray<Seat> = [0, 1, 2, 3];

// The wire's Hand: same shape, mutable arrays.
const wire = (hand: Hand) => ({ type: hand.type, cards: [...hand.cards] });

// The Table one Seat's player sees: every count, only their own cards.
function tableFor(game: GameState, mySeat: Seat): RoyaltySnapshot {
  return {
    phase: "playing",
    gameNumber: 1,
    turn: game.turn,
    seats: SEATS.map((seat) => ({
      seat,
      occupant: { kind: "bot", strategy: "hard" },
      cardCount: game.players[seat].hand.length,
      finished: game.players[seat].finishedAt !== null,
      passed: game.trick.passedThisTrick.has(seat),
    })),
    top: game.trick.top === null ? null : wire(game.trick.top),
    lastPlayer: game.trick.lastPlayer,
    log: game.log.map((entry) =>
      entry.action === "play" ? { ...entry, hand: wire(entry.hand) } : entry,
    ),
    titles: null,
    mySeat,
    myHand: [...game.players[mySeat].hand],
  };
}

const held = (hand: ReadonlyArray<Card>, card: Card) =>
  hand.some((c) => c.rank === card.rank && c.suit === card.suit);

// The cards of a play; throws on a pass, so a test fails loudly.
function cardsOf(move: RoyaltyIntent | null): ReadonlyArray<Card> {
  if (move?.kind !== "royalty.play_hand") {
    throw new Error(`expected a play, got ${move?.kind ?? "nothing"}`);
  }

  return move.payload.cards;
}

const dealt = dealGame(7, 0);

// A Game one play in, so the next Seat must beat a single.
function afterALead(): GameState {
  const lead = cardsOf(chooseMove(tableFor(dealt, 0), "easy"));
  const hand = classifyHand(dealt.players[0].hand.filter((c) => held(lead, c)));

  if (hand === null) {
    throw new Error("expected a Hand");
  }

  return applyPlay(dealt, 0, { kind: "play", hand });
}

describe("gameStateFromTable", () => {
  it("gives the strategy only my hand and opponents' counts", () => {
    const state = gameStateFromTable(tableFor(dealt, 0));

    expect(state?.players[0].hand).toEqual(dealt.players[0].hand);

    for (const seat of [1, 2, 3] as const) {
      expect(state?.players[seat].hand).toHaveLength(dealt.players[seat].hand.length);
    }
  });

  it("is null when it isn't my turn", () => {
    expect(myTurn(tableFor(dealt, 2))).toBe(false);
    expect(gameStateFromTable(tableFor(dealt, 2))).toBeNull();
  });
});

describe("chooseMove", () => {
  it("plays a legal Hand from my hand on a lead", () => {
    for (const strategy of ["easy", "hard"] as const) {
      const cards = cardsOf(chooseMove(tableFor(dealt, 0), strategy));

      expect(cards.every((c) => held(dealt.players[0].hand, c))).toBe(true);
    }
  });

  it("answers a lead with a play or a pass from the next Seat", () => {
    const game = afterALead();
    const move = chooseMove(tableFor(game, game.turn), "hard");

    expect(["royalty.play_hand", "royalty.pass"]).toContain(move?.kind);
  });

  it("is null when it isn't my turn", () => {
    expect(chooseMove(tableFor(dealt, 3), "easy")).toBeNull();
  });
});

describe("illegalIntent", () => {
  it("expects cannot_pass_lead for a pass on a lead", () => {
    const { intent, expected } = illegalIntent(tableFor(dealt, 0), seededRng(1));

    expect(intent.kind).toBe("royalty.pass");
    expect(expected).toEqual(["cannot_pass_lead"]);
  });

  it("sends a card I don't hold when beating, expecting illegal_move or illegal_hand", () => {
    const game = afterALead();
    const table = tableFor(game, game.turn);

    for (let seed = 0; seed < 20; seed += 1) {
      const { intent, expected } = illegalIntent(table, seededRng(seed));

      const cards = cardsOf(intent);

      expect(expected).toEqual(["illegal_move", "illegal_hand"]);
      expect(cards).toHaveLength(1);
      expect(cards.some((c) => held(table.myHand ?? [], c))).toBe(false);
    }
  });
});

describe("turnWaitMs", () => {
  it("covers four slow turns", () => {
    expect(turnWaitMs(4000)).toBe(47_000);
    expect(turnWaitMs(50)).toBe(30_000);
  });
});

describe("pickHumans", () => {
  it("stays in range and reaches both ends", () => {
    const rng = seededRng(3);
    const picks = new Set(Array.from({ length: 200 }, () => pickHumans(rng, { min: 1, max: 3 })));

    expect([...picks].toSorted((a, b) => a - b)).toEqual([1, 2, 3]);
  });
});
