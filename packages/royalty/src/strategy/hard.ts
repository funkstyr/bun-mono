import { enumerateLegalPlays, rankIndex, RANK_ORDER, SUIT_ORDER } from "../engine";
import type { Card, GameState, Hand, Rank, Seat, TributeState } from "../engine";
import { cardKey, computeCardsOut } from "./cards-out";
import { PASS_THRESHOLD, scorePlay, scoreReturnCard } from "./scoring";
import type { BotAction, Strategy } from "./types";

export function decidePlay(state: GameState, seat: Seat): BotAction {
  const ownHand = state.players[seat].hand;
  const top = state.trick.top;
  const candidates = enumerateLegalPlays(ownHand, top);

  if (candidates.length === 0) {
    return { kind: "pass" };
  }

  const cardsOut = computeCardsOut(state, seat);

  let bestHand: Hand | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const c of candidates) {
    const s = scorePlay(c, state, ownHand, cardsOut, seat);

    if (s > bestScore) {
      bestScore = s;
      bestHand = c;
    }
  }

  if (bestHand === null) {
    return { kind: "pass" };
  }

  if (top !== null && bestScore <= PASS_THRESHOLD) {
    return { kind: "pass" };
  }

  return { kind: "play", hand: bestHand };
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

  const bombAsk = bombCompletionAsk(askerHand, state.missed, known);

  if (bombAsk !== null) {
    return { kind: "ask", card: bombAsk };
  }

  const fallback = highestUnknown(known);

  return { kind: "ask", card: fallback };
}

export function decideTributeReturn(
  state: TributeState,
  giverHand: ReadonlyArray<Card>,
): BotAction {
  const receivedKeys = new Set<string>();

  for (const c of state.received) {
    receivedKeys.add(cardKey(c));
  }

  const eligible = giverHand.filter((c) => !receivedKeys.has(cardKey(c)));
  const scored = eligible.map((c) => ({ card: c, cost: scoreReturnCard(c, giverHand) }));
  scored.sort((a, b) => a.cost - b.cost);

  const cards = scored.slice(0, state.returnsRemaining).map((s) => s.card);

  return { kind: "return", cards };
}

export const hard: Strategy = { decidePlay, decideTributeAsk, decideTributeReturn };

function bombCompletionAsk(
  askerHand: ReadonlyArray<Card>,
  missed: ReadonlyArray<Card>,
  known: ReadonlySet<string>,
): Card | null {
  const counts = new Map<Rank, Array<Card>>();

  for (const c of askerHand) {
    let arr = counts.get(c.rank);

    if (!arr) {
      arr = [];
      counts.set(c.rank, arr);
    }

    arr.push(c);
  }

  const triples: Array<{ rank: Rank; group: ReadonlyArray<Card> }> = [];

  for (const [rank, group] of counts) {
    if (group.length !== 3) {
      continue;
    }

    if (missed.some((m) => m.rank === rank)) {
      continue;
    }

    triples.push({ rank, group });
  }

  triples.sort((a, b) => rankIndex(b.rank) - rankIndex(a.rank));

  for (const { rank, group } of triples) {
    const suitsHeld = new Set(group.map((c) => c.suit));

    for (const suit of SUIT_ORDER) {
      if (suitsHeld.has(suit)) {
        continue;
      }

      const candidate: Card = { rank, suit };

      if (!known.has(cardKey(candidate))) {
        return candidate;
      }
    }
  }

  return null;
}

function highestUnknown(known: ReadonlySet<string>): Card {
  for (const rank of RANK_ORDER.toReversed()) {
    for (const suit of SUIT_ORDER.toReversed()) {
      const candidate: Card = { rank, suit };

      if (!known.has(cardKey(candidate))) {
        return candidate;
      }
    }
  }

  return { rank: 3, suit: "C" };
}
