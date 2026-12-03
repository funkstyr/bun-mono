import { describe, expect, it } from "vitest";

import { decide } from "./bot";
import {
  ALL_SEATS,
  applyPlay,
  beats,
  classifyHand,
  dealGame,
  enumerateLegalPlays,
  freshDeck,
  gameIsOver,
} from "./engine";
import type { Action, Card, GameState, Hand, HandType, Seat } from "./engine";
import type { StrategyName } from "./strategy";

// Every Hand that reaches the table must be legal, whoever chose it: a bot
// strategy, a random legal player, or a caller sending garbage. These tests
// play whole Games and check each accepted move against the rules.

const HAND_TYPES: ReadonlyArray<HandType> = [
  "single",
  "pair",
  "triple",
  "bomb",
  "straight",
  "doubles-straight",
];

const MAX_MOVES = 1000;

type Chooser = (state: GameState, seat: Seat, random: () => number) => Action;

function seeded(seed: number): () => number {
  let a = seed >>> 0;

  return () => {
    a = (a + 0x6d_2b_79_f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function pick<T>(items: ReadonlyArray<T>, random: () => number): T {
  const item = items[Math.floor(random() * items.length)];

  if (item === undefined) {
    throw new Error("pick from an empty list");
  }

  return item;
}

const botOf =
  (strategy: StrategyName): Chooser =>
  (state, seat) => {
    const move = decide({ phase: "play", strategy, state, seat });

    if (move.kind !== "play" && move.kind !== "pass") {
      throw new Error(`bot chose ${move.kind} during play`);
    }

    return move;
  };

const randomLegal: Chooser = (state, seat, random) => {
  const plays = enumerateLegalPlays(state.players[seat].hand, state.trick.top);
  const canPass = state.trick.top !== null;

  if (plays.length === 0 || (canPass && random() < 0.25)) {
    return { kind: "pass" };
  }

  return { kind: "play", hand: pick(plays, random) };
};

// Each Seat's cards plus every card played so far is the whole deck, once.
function expectDeckConserved(state: GameState): void {
  const held = ALL_SEATS.flatMap((seat) => state.players[seat].hand);
  const played = state.log.flatMap((entry) => (entry.action === "play" ? entry.hand.cards : []));
  const keys = [...held, ...played].map((c) => `${String(c.rank)}${c.suit}`);

  expect(new Set(keys).size).toBe(52);
  expect(keys).toHaveLength(52);
}

// Every rule a just-accepted move broke, in words; empty when it was legal.
function ruleBreaks(before: GameState, seat: Seat, after: GameState): Array<string> {
  const entry = after.log.at(-1);
  const breaks: Array<string> = [];

  if (entry?.seat !== seat || before.turn !== seat) {
    breaks.push("moved out of turn");
  }

  if (before.players[seat].finishedAt !== null || before.trick.passedThisTrick.has(seat)) {
    breaks.push("moved after going out or passing this Trick");
  }

  if (entry?.action !== "play") {
    return before.trick.top === null ? [...breaks, "passed on an empty Trick"] : breaks;
  }

  if (classifyHand(entry.hand.cards)?.type !== entry.hand.type) {
    breaks.push(`cards aren't a ${entry.hand.type}`);
  }

  const held = (card: Card) =>
    before.players[seat].hand.some((c) => c.rank === card.rank && c.suit === card.suit);

  if (!entry.hand.cards.every(held)) {
    breaks.push("played a card it didn't hold");
  }

  if (before.trick.top !== null && !beats(entry.hand, before.trick.top)) {
    breaks.push("didn't beat the top Hand");
  }

  return breaks;
}

function expectLegalMove(before: GameState, seat: Seat, after: GameState): void {
  expect(ruleBreaks(before, seat, after)).toEqual([]);
}

function playGame(seed: number, choosers: Record<Seat, Chooser>): GameState {
  const random = seeded(seed);
  let state = dealGame(seed, "three-of-clubs-holder");

  for (let move = 0; move < MAX_MOVES && !gameIsOver(state); move++) {
    const seat = state.turn;
    const next = applyPlay(state, seat, choosers[seat](state, seat, random));

    expect(next, `seed ${seed}: seat ${seat}'s chosen move was refused`).not.toBe(state);
    expectLegalMove(state, seat, next);
    expectDeckConserved(next);
    expect(gameIsOver(next) || next.players[next.turn].finishedAt === null).toBe(true);

    state = next;
  }

  return state;
}

describe("every accepted move is legal", () => {
  const lineups: Array<[string, Record<Seat, Chooser>]> = [
    ["four hard bots", { 0: botOf("hard"), 1: botOf("hard"), 2: botOf("hard"), 3: botOf("hard") }],
    ["easy vs hard", { 0: botOf("easy"), 1: botOf("hard"), 2: botOf("easy"), 3: botOf("hard") }],
    ["random legal players", { 0: randomLegal, 1: randomLegal, 2: randomLegal, 3: randomLegal }],
    ["random vs hard", { 0: randomLegal, 1: botOf("hard"), 2: randomLegal, 3: botOf("hard") }],
  ];

  for (const [name, choosers] of lineups) {
    it(`${name}: 40 Games finish with legal moves only`, () => {
      for (let seed = 1; seed <= 40; seed++) {
        const end = playGame(seed * 7919, choosers);

        expect(gameIsOver(end)).toBe(true);
        expect(new Set(end.finishingOrder).size).toBe(3);
      }
    });
  }
});

function randomCards(random: () => number): Array<Card> {
  const deck = freshDeck();
  const count = 1 + Math.floor(random() * 6);

  return Array.from({ length: count }, () => pick(deck, random));
}

describe("applyPlay refuses what the rules don't allow", () => {
  it("a random hand with a random declared type is only accepted when it is legal", () => {
    const random = seeded(42);
    let accepted = 0;

    for (let attempt = 0; attempt < 3000; attempt++) {
      let state = dealGame(attempt, "three-of-clubs-holder");

      // Open a trick half the time, so beating a top hand is exercised too.
      if (random() < 0.5) {
        state = applyPlay(
          state,
          state.turn,
          randomLegal(state, state.turn, () => 0.9),
        );
      }

      const seat = state.turn;
      const holding = state.players[seat].hand;
      const cards = random() < 0.5 ? randomCards(random) : holding.filter(() => random() < 0.2);
      const hand: Hand = { type: pick(HAND_TYPES, random), cards };
      const next = applyPlay(state, seat, { kind: "play", hand });

      if (next === state) {
        continue;
      }

      accepted += 1;
      expectLegalMove(state, seat, next);
      expectDeckConserved(next);
    }

    expect(accepted).toBeGreaterThan(0);
  });

  it("refuses a hand whose declared type doesn't match its cards", () => {
    const state = dealGame(1, "three-of-clubs-holder");
    const [first] = state.players[state.turn].hand;

    if (first === undefined) {
      throw new Error("empty hand");
    }

    expect(
      applyPlay(state, state.turn, { kind: "play", hand: { type: "bomb", cards: [first] } }),
    ).toBe(state);
  });

  it("refuses a hand that repeats one card", () => {
    const state = dealGame(1, "three-of-clubs-holder");
    const [first] = state.players[state.turn].hand;

    if (first === undefined) {
      throw new Error("empty hand");
    }

    const doubled: Hand = { type: "pair", cards: [first, { ...first }] };

    expect(applyPlay(state, state.turn, { kind: "play", hand: doubled })).toBe(state);
  });

  it("refuses a move from a Seat whose turn it isn't", () => {
    const state = dealGame(3, "three-of-clubs-holder");
    const other = ALL_SEATS.find((seat) => seat !== state.turn) ?? 0;
    const [first] = state.players[other].hand;

    if (first === undefined) {
      throw new Error("empty hand");
    }

    expect(
      applyPlay(state, other, { kind: "play", hand: { type: "single", cards: [first] } }),
    ).toBe(state);
  });
});
