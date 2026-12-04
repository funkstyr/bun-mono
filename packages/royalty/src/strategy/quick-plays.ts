import { cardKey } from "../card/card-labels";
import { rankIndex } from "../engine";
import type { Hand, HandType } from "../engine";

const TYPE_ORDER: Record<HandType, number> = {
  single: 0,
  pair: 1,
  triple: 2,
  bomb: 3,
  straight: 4,
  "doubles-straight": 5,
};

// A stable React key for one exact play (which cards, not just which ranks).
export function playKey(play: Hand): string {
  return `${play.type}:${play.cards.map(cardKey).join(",")}`;
}

function playSignature(play: Hand): string {
  const ranks = play.cards
    .map((c) => rankIndex(c.rank))
    .toSorted((a, b) => a - b)
    .join(",");

  return `${play.type}:${ranks}`;
}

function dedupePlays(plays: ReadonlyArray<Hand>): Array<Hand> {
  const seen = new Map<string, Hand>();

  for (const p of plays) {
    const sig = playSignature(p);

    if (!seen.has(sig)) {
      seen.set(sig, p);
    }
  }

  return Array.from(seen.values());
}

function lowestRankIndex(play: Hand): number {
  let min = Infinity;

  for (const c of play.cards) {
    const idx = rankIndex(c.rank);

    if (idx < min) {
      min = idx;
    }
  }

  return min;
}

function sortPlays(plays: ReadonlyArray<Hand>): Array<Hand> {
  return plays.toSorted((a, b) => {
    const typeDiff = TYPE_ORDER[a.type] - TYPE_ORDER[b.type];

    if (typeDiff !== 0) {
      return typeDiff;
    }

    const lenDiff = a.cards.length - b.cards.length;

    if (lenDiff !== 0) {
      return lenDiff;
    }

    return lowestRankIndex(a) - lowestRankIndex(b);
  });
}

// The multi-card legal plays offered as one-tap shortcuts: singles left out, one
// play per type and set of ranks (suits don't matter), ordered by hand type, then
// length, then lowest rank.
export function quickPlaysFrom(legalPlays: ReadonlyArray<Hand>): Array<Hand> {
  return sortPlays(dedupePlays(legalPlays.filter((p) => p.type !== "single")));
}
