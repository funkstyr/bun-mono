import { describe, expect, it } from "vitest";

import type { ArchivedMove, GameArchive } from "@projects/royalty/game-archive";

import { readArchive, summarizeArchives } from "./archive-summary";

const THREE = { rank: 3, suit: "C" } as const;

function move(seat: 0 | 1 | 2 | 3, by: "human" | "bot", action: "play" | "pass"): ArchivedMove {
  return action === "pass"
    ? { seat, by, action, cards: [], handType: null, phase: "beat", ts: 0 }
    : { seat, by, action, cards: [THREE], handType: "single", phase: "lead", ts: 0 };
}

type CurrentArchive = Extract<GameArchive, { version: 2 }>;

function archive(overrides: Partial<CurrentArchive>): CurrentArchive {
  return {
    version: 2,
    tribute: null,
    gameNumber: 1,
    seed: 1,
    opener: 0,
    startedAt: 0,
    endedAt: 60_000,
    seating: [
      { kind: "human", playerId: "g-a" },
      { kind: "bot", strategy: "hard" },
      { kind: "bot", strategy: "easy" },
      { kind: "bot", strategy: "hard" },
    ],
    moves: [],
    vacates: [],
    titles: { 0: "king", 1: "queen", 2: "third", 3: "joker" },
    ...overrides,
  };
}

describe("summarizeArchives", () => {
  const stayed = archive({
    moves: [move(0, "human", "play"), move(1, "bot", "pass"), move(2, "bot", "play")],
  });

  const left = archive({
    endedAt: 120_000,
    titles: { 0: "joker", 1: "king", 2: "queen", 3: "third" },
    moves: [move(0, "human", "pass"), move(0, "bot", "play"), move(3, "bot", "play")],
    vacates: [{ seat: 0, playerId: "g-a", moveIndex: 1, cardsLeft: 12, ts: 10 }],
  });

  const summary = summarizeArchives([stayed, left]);

  it("counts Games and median length", () => {
    expect(summary.games).toBe(2);
    expect(summary.medianMoves).toBe(3);
    expect(summary.medianDurationMs).toBe(90_000);
  });

  it("splits moves by who made them, a vacated human's later moves going to the bot", () => {
    expect(summary.byOccupant.human).toMatchObject({ moves: 2, passRate: 0.5 });
    expect(summary.byOccupant["bot:hard"]).toMatchObject({ moves: 3 });
    expect(summary.byOccupant["bot:easy"]).toMatchObject({ moves: 1, passRate: 0 });
  });

  it("counts hand types per occupant", () => {
    expect(summary.byOccupant.human?.handTypes).toEqual({ single: 1 });
  });

  it("credits titles only to whoever was dealt in and finished the hand", () => {
    expect(summary.byOccupant.human?.titles).toEqual({ king: 1 });
    expect(summary.byOccupant["bot:hard"]?.titles).toEqual({
      queen: 1,
      joker: 1,
      king: 1,
      third: 1,
    });
  });
});

describe("readArchive", () => {
  it("reads a valid v1 archive, from before Rooms had a tribute", () => {
    const { tribute: _tribute, ...game } = archive({});

    expect(readArchive(JSON.stringify({ slug: "abcd1234", ...game, version: 1 }))).toMatchObject({
      version: 1,
      gameNumber: game.gameNumber,
    });
  });

  it("reads a v2 archive of a Game dealt after a tribute", () => {
    const exchange = { asker: 0, target: 3, received: [THREE], returned: [THREE] } as const;
    const game = archive({ gameNumber: 2, tribute: { king: exchange, queen: exchange } });

    expect(readArchive(JSON.stringify(game))).toMatchObject({ version: 2, tribute: game.tribute });
  });

  it("returns null for a half-written file instead of throwing", () => {
    expect(readArchive('{"version":1,"gameNumber":')).toBeNull();
  });

  it("returns null for JSON that isn't an archive", () => {
    expect(readArchive('{"hello":"world"}')).toBeNull();
  });
});
