import { expect, test } from "vitest";

import { fanLayout, rankGroups } from "./fan-layout";

const PHONE = { width: 343, cardWidth: 44, minStrip: 24 } as const;

// A typical dealt hand: 13 cards in 9 ranks (a pair, a triple, another pair, the rest singles).
const DEALT = [2, 1, 3, 1, 1, 2, 1, 1, 1] as const;

// How far each card's left edge is from the next one's: the part of it left uncovered.
function strips(offsets: ReadonlyArray<number>, cardWidth: number): Array<number> {
  return offsets.map((x, i) => Math.min(cardWidth, (offsets[i + 1] ?? x + cardWidth) - x));
}

function step(offsets: ReadonlyArray<number>): number {
  return (offsets[1] ?? 0) - (offsets[0] ?? 0);
}

function right(offsets: ReadonlyArray<number>, cardWidth: number): number {
  return (offsets.at(-1) ?? 0) + cardWidth;
}

test("13 cards fit one row of 343px, every strip at least 24px", () => {
  const { offsets } = fanLayout({ ...PHONE, groups: DEALT });

  expect(offsets).toHaveLength(13);
  expect(offsets[0]).toBeGreaterThanOrEqual(0);
  expect(right(offsets, 44)).toBeLessThanOrEqual(343);
  expect(Math.min(...strips(offsets, 44))).toBeGreaterThanOrEqual(24);
});

test("13 cards of 13 ranks still fit 343px with 24px strips", () => {
  const { offsets } = fanLayout({ ...PHONE, groups: Array.from({ length: 13 }, () => 1) });

  expect(right(offsets, 44)).toBeLessThanOrEqual(343);
  expect(Math.min(...strips(offsets, 44))).toBeGreaterThanOrEqual(24);
});

test("a rank group's cards sit closer together than the cards either side of a group gap", () => {
  const { offsets } = fanLayout({ ...PHONE, groups: DEALT });

  // Cards 0 and 1 are the pair; card 2 starts the next rank.
  const inPair = (offsets[1] ?? 0) - (offsets[0] ?? 0);
  const acrossGap = (offsets[2] ?? 0) - (offsets[1] ?? 0);

  expect(acrossGap).toBeGreaterThan(inPair);
});

test("7 cards overlap less than 13", () => {
  const thirteen = fanLayout({ ...PHONE, groups: DEALT });
  const seven = fanLayout({ ...PHONE, groups: [2, 1, 3, 1] });

  expect(step(seven.offsets)).toBeGreaterThan(step(thirteen.offsets));
  expect(right(seven.offsets, 44)).toBeLessThanOrEqual(343);
});

test("a short hand doesn't overlap at all, and sits in the middle", () => {
  const { offsets } = fanLayout({ ...PHONE, groups: [1, 1, 1] });

  expect(Math.min(...strips(offsets, 44))).toBe(44);

  const left = offsets[0] ?? 0;

  expect(left).toBeCloseTo(343 - right(offsets, 44), 5);
});

test("1 card sits in the middle", () => {
  expect(fanLayout({ ...PHONE, groups: [1] }).offsets).toEqual([(343 - 44) / 2]);
});

test("no cards, no offsets", () => {
  expect(fanLayout({ ...PHONE, groups: [] }).offsets).toEqual([]);
});

test("too narrow for 24px strips, the cards still stay inside the edge", () => {
  const { offsets } = fanLayout({ ...PHONE, width: 280, groups: DEALT });

  expect(offsets[0]).toBeGreaterThanOrEqual(0);
  expect(right(offsets, 44)).toBeLessThanOrEqual(280 + 1e-9);
});

// Each row's strips: a card's strip ends where the next card in its own row starts.
function rowStrips(layout: { offsets: Array<number>; rows: Array<number> }, cardWidth: number) {
  return layout.offsets.map((x, i) => {
    const next = layout.rows[i + 1] === layout.rows[i] ? layout.offsets[i + 1] : undefined;

    return Math.min(cardWidth, (next ?? x + cardWidth) - x);
  });
}

test("13 cards of a dealt hand stay one row", () => {
  const layout = fanLayout({ ...PHONE, groups: DEALT });

  expect(layout.rowCount).toBe(1);
  expect(new Set(layout.rows)).toEqual(new Set([0]));
});

// The King mid-Tribute: 13 cards and the 2 asked for. One row of 343px would leave ~21px strips.
test("15 cards take two rows of 343px, every strip at least 24px", () => {
  const layout = fanLayout({ ...PHONE, groups: [...DEALT, 1, 1] });

  expect(layout.rowCount).toBe(2);
  expect(layout.offsets).toHaveLength(15);
  expect(layout.rows).toHaveLength(15);
  expect(Math.min(...rowStrips(layout, 44))).toBeGreaterThanOrEqual(24);
  expect(Math.min(...layout.offsets)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...layout.offsets) + 44).toBeLessThanOrEqual(343);
});

test("14 cards take two rows too, the first holding the lower ranks", () => {
  const layout = fanLayout({ ...PHONE, groups: [...DEALT, 1] });

  expect(layout.rowCount).toBe(2);
  expect(layout.rows).toEqual(layout.rows.toSorted((a, b) => a - b));
  expect(Math.min(...rowStrips(layout, 44))).toBeGreaterThanOrEqual(24);
});

test("two rows split between rank groups, near the middle", () => {
  // 15 cards: a pair, a triple, ...; the split falls where a group ends.
  const groups = [2, 3, 2, 1, 2, 1, 1, 2, 1];
  const layout = fanLayout({ ...PHONE, groups });
  const firstRow = layout.rows.filter((row) => row === 0).length;

  let end = 0;

  const boundaries = groups.map((size) => (end += size));

  expect(boundaries).toContain(firstRow);
  expect(Math.abs(firstRow - 7.5)).toBeLessThanOrEqual(1.5);
});

test("a hand too big even for two rows of 24px strips stays one row, inside the edge", () => {
  const layout = fanLayout({ ...PHONE, width: 150, groups: Array.from({ length: 15 }, () => 1) });

  expect(layout.rowCount).toBe(1);
  expect(Math.min(...layout.offsets)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...layout.offsets) + 44).toBeLessThanOrEqual(150 + 1e-9);
});

test("a row not measured yet (0 wide) is one row, never two", () => {
  expect(fanLayout({ ...PHONE, width: 0, groups: DEALT }).rowCount).toBe(1);
});

test("a hand's rank groups are its runs of same-rank cards", () => {
  expect(
    rankGroups([
      { rank: 3, suit: "C" },
      { rank: 3, suit: "H" },
      { rank: 7, suit: "S" },
      { rank: 9, suit: "C" },
      { rank: 9, suit: "D" },
      { rank: 9, suit: "S" },
    ]),
  ).toEqual([2, 1, 3]);
  expect(rankGroups([])).toEqual([]);
});
