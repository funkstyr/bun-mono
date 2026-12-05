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
  // Each card's left edge, px from its row's left.
  offsets: Array<number>;
  // Each card's row: 0 on top. Later cards (higher ranks) go in the lower row.
  rows: Array<number>;
  // 1, or 2 when one row would leave less than `minStrip` of a card showing.
  rowCount: number;
};

// A hand as one overlapping row, or two when one can't keep `minStrip` of every card showing but
// two can (the King mid-Tribute holds 15). Each row is laid out alone (see `rowOffsets`); two rows split
// between rank groups near the middle, so pairs and triples stay whole.
export function fanLayout({ groups, width, cardWidth, minStrip }: FanLayoutInput): FanLayout {
  const sizes = groups.filter((size) => size > 0);
  const count = sizes.reduce((sum, size) => sum + size, 0);
  const fits = Math.floor(Math.max(0, width - cardWidth) / minStrip) + 1;

  // Two rows only when both fit: a row too narrow even for that (or not measured yet, 0 wide)
  // keeps one, its strips shrinking, so the fan never jumps between layouts as it's measured.
  if (count <= fits || count > 2 * fits) {
    return {
      offsets: rowOffsets(sizes, width, cardWidth, minStrip),
      rows: sizes.flatMap((size) => Array.from({ length: size }, () => 0)),
      rowCount: 1,
    };
  }

  const [top, bottom] = splitGroups(sizes, splitAt(sizes, count, fits));
  const topCount = top.reduce((sum, size) => sum + size, 0);

  return {
    offsets: [
      ...rowOffsets(top, width, cardWidth, minStrip),
      ...rowOffsets(bottom, width, cardWidth, minStrip),
    ],
    rows: Array.from({ length: count }, (_, i) => (i < topCount ? 0 : 1)),
    rowCount: 2,
  };
}

// How many cards go in the top row: the end of a rank group nearest the middle that leaves
// neither row more than `fits`; failing that, half (a group split across the rows).
function splitAt(sizes: ReadonlyArray<number>, count: number, fits: number): number {
  let best = Math.ceil(count / 2);
  let bestDistance = Infinity;
  let end = 0;

  for (const size of sizes) {
    end += size;

    const distance = Math.abs(end - count / 2);

    if (end <= fits && count - end <= fits && distance < bestDistance) {
      best = end;
      bestDistance = distance;
    }
  }

  return best;
}

// Rank groups cut after the first `at` cards: the groups before and after it.
function splitGroups(sizes: ReadonlyArray<number>, at: number): [Array<number>, Array<number>] {
  const top: Array<number> = [];
  const bottom: Array<number> = [];

  let seen = 0;

  for (const size of sizes) {
    const before = Math.min(size, Math.max(0, at - seen));

    if (before > 0) {
      top.push(before);
    }

    if (size > before) {
      bottom.push(size - before);
    }

    seen += size;
  }

  return [top, bottom];
}

// One row: cards spread out while it has room and overlap more as it fills, never leaving less
// than `minStrip` of a card showing; the gap between rank groups gives way first. Only when even
// `minStrip` doesn't fit does the strip shrink: no card ever sits past the edge. Centred.
function rowOffsets(
  sizes: ReadonlyArray<number>,
  width: number,
  cardWidth: number,
  minStrip: number,
): Array<number> {
  const count = sizes.reduce((sum, size) => sum + size, 0);
  const gaps = Math.max(0, sizes.length - 1);
  const room = Math.max(0, width - cardWidth);

  if (count === 0) {
    return [];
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

  return offsets;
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
