import { compareCards, enumerateLegalPlays, RANK_ORDER, SUIT_ORDER, topCard } from "../engine";
import type { Card, GameState, Hand, Seat, TributeState } from "../engine";
import type { BotAction, Strategy } from "./types";

export function decidePlay(state: GameState, seat: Seat): BotAction {
  const holding = state.players[seat].hand;
  const top = state.trick.top;

  if (top === null) {
    const lowestSingle = lowestCard(holding);

    if (lowestSingle === null) {
      return { kind: "pass" };
    }

    return { kind: "play", hand: { type: "single", cards: [lowestSingle] } };
  }

  const best = enumerateLegalPlays(holding, top).reduce<Hand | null>(
    (lo, h) => (lo === null || compareHands(h, lo) < 0 ? h : lo),
    null,
  );

  if (best === null) {
    return { kind: "pass" };
  }

  return { kind: "play", hand: best };
}

export function decideTributeAsk(state: TributeState, askerHand: ReadonlyArray<Card>): BotAction {
  const known = new Set<string>();

  for (const c of askerHand) {
    known.add(cardKey(c));
  }

  for (const c of state.missed) {
    known.add(cardKey(c));
  }

  for (const c of state.received) {
    known.add(cardKey(c));
  }

  for (const rank of RANK_ORDER.toReversed()) {
    for (const suit of SUIT_ORDER.toReversed()) {
      const candidate: Card = { rank, suit };

      if (!known.has(cardKey(candidate))) {
        return { kind: "ask", card: candidate };
      }
    }
  }

  return { kind: "ask", card: { rank: 3, suit: "C" } };
}

export function decideTributeReturn(
  state: TributeState,
  giverHand: ReadonlyArray<Card>,
): BotAction {
  const sorted = giverHand.toSorted(compareCards);
  const cards = sorted.slice(0, state.returnsRemaining);

  return { kind: "return", cards };
}

export const easy: Strategy = { decidePlay, decideTributeAsk, decideTributeReturn };

function cardKey(c: Card): string {
  return `${c.rank}${c.suit}`;
}

function lowestCard(cards: ReadonlyArray<Card>): Card | null {
  return cards.reduce<Card | null>(
    (lo, c) => (lo === null || compareCards(c, lo) < 0 ? c : lo),
    null,
  );
}

function compareHands(a: Hand, b: Hand): number {
  return compareCards(topCard(a), topCard(b));
}
