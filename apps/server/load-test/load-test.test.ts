import { describe, expect, it } from "vitest";

import { abandonPoint, emptyCell, jitter, occupiedCell, outcomeOf, seededRng } from "./choices";
import { parseOptions } from "./options";
import { bump, failures, formatReport, newStats, percentile } from "./stats";

const board = ["X", null, "O", null, "X", null, null, null, "O"] as const;

describe("seededRng", () => {
  it("repeats the same sequence for the same seed", () => {
    const a = seededRng(42);
    const b = seededRng(42);

    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it("stays within [0, 1)", () => {
    const rng = seededRng(7);
    const draws = Array.from({ length: 1000 }, rng);

    expect(draws.every((n) => n >= 0 && n < 1)).toBe(true);
  });
});

describe("move choices", () => {
  it("only picks empty cells for a legal move", () => {
    const rng = seededRng(1);
    const picks = new Set(Array.from({ length: 200 }, () => emptyCell(rng, [...board])));

    expect([...picks].toSorted((a, b) => (a ?? 0) - (b ?? 0))).toEqual([1, 3, 5, 6, 7]);
  });

  it("only picks taken cells for an illegal move", () => {
    const rng = seededRng(1);
    const picks = new Set(Array.from({ length: 200 }, () => occupiedCell(rng, [...board])));

    expect([...picks].toSorted((a, b) => (a ?? 0) - (b ?? 0))).toEqual([0, 2, 4, 8]);
  });

  it("has no illegal move on an empty board", () => {
    expect(
      occupiedCell(
        seededRng(1),
        Array.from({ length: 9 }, () => null),
      ),
    ).toBeNull();
  });

  it("keeps think time within half to one and a half of the average", () => {
    const rng = seededRng(3);
    const pauses = Array.from({ length: 500 }, () => jitter(rng, 200));

    expect(Math.min(...pauses)).toBeGreaterThanOrEqual(100);
    expect(Math.max(...pauses)).toBeLessThanOrEqual(300);
  });

  it("never abandons at rate 0, and always after the first move at rate 1", () => {
    const rng = seededRng(5);

    expect(abandonPoint(rng, 0)).toBeNull();

    const points = Array.from({ length: 200 }, () => abandonPoint(rng, 1));

    expect(points.every((p) => p !== null && p >= 1 && p <= 4)).toBe(true);
  });
});

describe("outcomeOf", () => {
  const base = { gameNumber: 1, board: [...board], players: { X: "a", O: "b" }, mySide: null };

  it("reads a win by side", () => {
    expect(outcomeOf({ ...base, status: { kind: "won", winner: "O", line: [2, 5, 8] } })).toBe(
      "o_won",
    );
  });

  it("is null while the game is still on", () => {
    expect(outcomeOf({ ...base, status: { kind: "playing", turn: "O" } })).toBeNull();
  });
});

describe("percentile", () => {
  const samples = [5, 1, 4, 2, 3, 10, 9, 8, 7, 6];

  it("uses nearest rank", () => {
    expect(percentile(samples, 50)).toBe(5);
    expect(percentile(samples, 95)).toBe(10);
    expect(percentile(samples, 0)).toBe(1);
  });

  it("is 0 with no samples", () => {
    expect(percentile([], 99)).toBe(0);
  });
});

describe("failures", () => {
  it("counts errors and unexpected rejections, not provoked ones", () => {
    const stats = newStats(0);

    bump(stats.expectedRejections, "illegal_move");
    bump(stats.unexpectedRejections, "not_your_turn");
    bump(stats.errors, "socket closed");
    bump(stats.errors, "socket closed");

    expect(failures(stats)).toBe(3);
    expect(formatReport(stats, 1000)).toContain("Errors              socket closed 2");
  });
});

describe("parseOptions", () => {
  it("fills defaults", () => {
    const parsed = parseOptions([], 99);

    expect(parsed).toMatchObject({
      ok: true,
      options: { url: "http://localhost:3000", tables: 10, durationMs: 60_000, seed: 99 },
    });
  });

  it("rejects rates outside 0..1", () => {
    const parsed = parseOptions(["--abandon", "1.5"], 1);

    expect(parsed.ok ? "" : parsed.message).toContain("--abandon must be between 0 and 1");
  });

  it("refuses a remote server unless told to", () => {
    expect(parseOptions(["--url", "https://example.com"], 1).ok).toBe(false);
    expect(parseOptions(["--url", "https://example.com", "--allow-remote"], 1).ok).toBe(true);
  });
});
