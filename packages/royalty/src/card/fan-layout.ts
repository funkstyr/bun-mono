import type { Card } from "../engine";

// Unhurried, a hand's cards sit side by side this far apart...
const CARD_SPACING_PX = 4;

// ...and a rank group sits this much further from the next one, so pairs and triples read as one.
const GROUP_GAP_PX = 8;

type FanLayoutInput = {
  // The size of each run of same-rank cards, in hand order: [2, 1, 3] is a pair, a single, a triple.
  groups: ReadonlyArray<number>;
  // The row's width, px.
  width: number;
  cardWidth: number;
  // The least of each card left uncovered by the next one, px.
  minStrip: number;
};

type FanLayout = {
  // Each card's left edge, px from the row's left.
  offsets: Array<number>;
};

// A hand as one overlapping row. Cards spread out while the row has room and overlap more as the
// hand grows, never leaving less than `minStrip` of a card showing; the gap between rank groups
// gives way first. Only when even `minStrip` doesn't fit does the strip shrink: no card ever
// sits past the edge. The row is centred.
export function fanLayout({ groups, width, cardWidth, minStrip }: FanLayoutInput): FanLayout {
  const sizes = groups.filter((size) => size > 0);
  const count = sizes.reduce((sum, size) => sum + size, 0);
  const gaps = Math.max(0, sizes.length - 1);
  const room = Math.max(0, width - cardWidth);

  if (count === 0) {
    return { offsets: [] };
  }

  const steps = count - 1;

  let step =
    steps === 0 ? 0 : Math.min(cardWidth + CARD_SPACING_PX, (room - gaps * GROUP_GAP_PX) / steps);

  let gap = GROUP_GAP_PX;

  if (steps > 0 && step < minStrip) {
    step = minStrip;
    gap = gaps === 0 ? 0 : Math.min(GROUP_GAP_PX, Math.max(0, (room - steps * step) / gaps));
  }

  if (steps > 0 && steps * step + gaps * gap > room) {
    step = room / steps;
    gap = 0;
  }

  const total = cardWidth + steps * step + gaps * gap;
  const offsets: Array<number> = [];

  let x = Math.max(0, (width - total) / 2);

  for (const [g, size] of sizes.entries()) {
    for (let i = 0; i < size; i++) {
      offsets.push(x);

      x += step;
    }

    x += g < gaps ? gap : 0;
  }

  return { offsets };
}

// The runs of same-rank cards in a hand, in order: what `fanLayout` gaps between.
export function rankGroups(hand: ReadonlyArray<Card>): Array<number> {
  const groups: Array<number> = [];

  for (const [i, card] of hand.entries()) {
    const last = groups.length - 1;

    if (i > 0 && hand[i - 1]?.rank === card.rank && last >= 0) {
      groups[last] = (groups[last] ?? 0) + 1;
    } else {
      groups.push(1);
    }
  }

  return groups;
}
