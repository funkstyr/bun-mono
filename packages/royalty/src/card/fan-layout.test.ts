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
