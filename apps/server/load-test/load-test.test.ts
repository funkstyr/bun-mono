import { describe, expect, it } from "vitest";

import { abandonPoint, emptyCell, jitter, occupiedCell, outcomeOf, seededRng } from "./choices";
import { parseOptions } from "./options";
import { bump, failures, formatProgress, formatReport, newStats, percentile } from "./stats";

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
    expect(formatReport(stats, 1000, "tictactoe")).toContain("Errors              socket closed 2");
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

const royalty = (...args: Array<string>) => parseOptions(["--kind", "royalty", ...args], 1);

describe("parseOptions — royalty", () => {
  it("defaults to tic-tac-toe with today's defaults", () => {
    expect(parseOptions([], 1)).toMatchObject({
      ok: true,
      options: { kind: "tictactoe", tables: 10, thinkMs: 250 },
    });
  });

  it("the stress profile sets its preset", () => {
    expect(royalty("--profile", "stress")).toMatchObject({
      ok: true,
      options: {
        tables: 50,
        humans: { min: 4, max: 4 },
        thinkMs: 50,
        leave: 0.02,
        illegal: 0.02,
        spectate: 0.1,
        durationMs: 60_000,
      },
    });
  });

  it("the realistic profile sets its preset", () => {
    expect(royalty("--profile", "realistic")).toMatchObject({
      ok: true,
      options: {
        tables: 10,
        humans: { min: 1, max: 3 },
        thinkMs: 4000,
        leave: 0.1,
        illegal: 0.02,
        spectate: 0.2,
        durationMs: 300_000,
      },
    });
  });

  it("an explicit flag beats the profile", () => {
    expect(royalty("--profile", "stress", "--tables", "3")).toMatchObject({
      ok: true,
      options: { tables: 3, thinkMs: 50 },
    });
  });

  it("royalty without a profile", () => {
    expect(royalty()).toMatchObject({
      ok: true,
      options: { kind: "royalty", humans: { min: 1, max: 4 }, thinkMs: 1000, leave: 0.05 },
    });
  });

  it("refuses a profile for tic-tac-toe", () => {
    const parsed = parseOptions(["--profile", "stress"], 1);

    expect(parsed.ok ? "" : parsed.message).toContain("--profile");
  });

  it("refuses an unknown kind", () => {
    expect(parseOptions(["--kind", "chess"], 1).ok).toBe(false);
  });

  it("refuses --humans 0, 5 and 3-2", () => {
    for (const humans of ["0", "5", "3-2"]) {
      expect(royalty("--humans", humans).ok).toBe(false);
    }
  });

  it("accepts --humans 2 as a fixed count", () => {
    expect(royalty("--humans", "2")).toMatchObject({
      ok: true,
      options: { humans: { min: 2, max: 2 } },
    });
  });
});

describe("the royalty report", () => {
  const stats = newStats(0);

  stats.royalty.gamesFinished.set(1, 3);
  stats.royalty.gamesFinished.set(4, 2);
  stats.royalty.titles.king = 2;
  stats.royalty.titles.joker = 1;
  stats.royalty.seatsDealt = 11;
  stats.royalty.leaves = 1;
  stats.royalty.passes = 7;
  stats.royalty.tributeAsks = 4;
  stats.royalty.tributeReturns = 2;
  stats.movesAccepted = 40;

  it("shows Games by table size and human titles", () => {
    const report = formatReport(stats, 10_000, "royalty");

    expect(report).toContain("Games finished      5  (1 person 3 · 4 people 2)  30.0/min");
    expect(report).toContain("Human titles        king 2 · queen 0 · third 0 · joker 1");
    expect(report).toContain("Human Seats dealt   11");
    expect(report).toContain("Left mid-Game       1");
    expect(report).toContain("Human moves         40  (7 passes)");
    expect(report).toContain("Human Tribute steps 4 asks · 2 returns");
    expect(report).toContain(
      "Compare in Grafana: human Seats dealt, left mid-Game and human moves",
    );
    expect(report).not.toContain("Rematches");
  });

  it("counts Royalty Games in the progress line", () => {
    expect(formatProgress(stats, 10_000, "royalty")).toContain("games 5");
  });
});
