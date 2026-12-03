import { describe, expect, it } from "vitest";

import type { GameArchive } from "@projects/room-server/royalty-archive";
import type { RoyaltySignal } from "@projects/room-server/royalty-signals";

import { royaltyArchiveSink } from "./royalty-archive-sink";

const ARCHIVE: GameArchive = {
  version: 1,
  gameNumber: 4,
  seed: 99,
  opener: 2,
  startedAt: Date.UTC(2026, 11, 3, 23, 50),
  endedAt: Date.UTC(2026, 11, 3, 23, 59),
  seating: [
    { kind: "human", playerId: "u1" },
    { kind: "bot", strategy: "hard" },
    { kind: "bot", strategy: "hard" },
    { kind: "bot", strategy: "easy" },
  ],
  moves: [],
  vacates: [],
  titles: { 0: "king", 1: "queen", 2: "third", 3: "joker" },
};

const ARCHIVED: RoyaltySignal = { kind: "royalty.game_archived", archive: ARCHIVE };

function recordingSink(fail = false) {
  const writes: Array<{ path: string; body: string }> = [];

  const sink = royaltyArchiveSink("/data/games", (path, body) => {
    writes.push({ path, body });

    return fail ? Promise.reject(new Error("disk full")) : Promise.resolve();
  });

  return { sink, writes };
}

describe("royaltyArchiveSink", () => {
  it("writes an archived Game under its UTC end date with the Room slug", () => {
    const { sink, writes } = recordingSink();

    sink(ARCHIVED, { slug: "abc" });

    expect(writes).toHaveLength(1);
    expect(writes[0]?.path).toBe("/data/games/2026/12/03/abc-4.json");
    expect(JSON.parse(writes[0]?.body ?? "{}")).toEqual({ slug: "abc", ...ARCHIVE });
  });

  it("ignores every other signal", () => {
    const { sink, writes } = recordingSink();

    sink({ kind: "game_started" }, { slug: "abc" });

    expect(writes).toEqual([]);
  });

  it("swallows a failed write", async () => {
    const { sink } = recordingSink(true);

    expect(() => sink(ARCHIVED, { slug: "abc" })).not.toThrow();

    await Promise.resolve();
  });
});
