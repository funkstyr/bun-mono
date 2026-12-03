import { describe, expect, it } from "vitest";

import type { GameArchive } from "@projects/room-server/royalty-archive";
import type { GameSignal } from "@projects/room-server/types";

import { archiveKeyFor, dataPointFor, writeSignals } from "./analytics-writer";
import type { AnalyticsSinks } from "./analytics-writer";

const PASS: GameSignal = {
  kind: "royalty.move",
  seat: 2,
  playerId: "g-abc",
  action: "pass",
  handType: null,
  cardCount: 0,
  phase: "beat",
  cardsLeftAfter: 9,
  decisionMs: 2500,
  gameNumber: 3,
  moveIndex: 11,
  humanSeats: 2,
};

const RESULT: GameSignal = {
  kind: "royalty.seat_result",
  seat: 1,
  occupant: "bot",
  finishedBy: "bot",
  playerId: null,
  strategy: "hard",
  title: "queen",
  moves: 14,
  passes: 5,
  gameNumber: 3,
  durationMs: 90_000,
  humanSeats: 2,
};

const ARCHIVE: GameArchive = {
  version: 1,
  gameNumber: 4,
  seed: 99,
  opener: 2,
  startedAt: Date.UTC(2026, 11, 3, 23, 50),
  endedAt: Date.UTC(2026, 11, 3, 23, 59),
  seating: [
    { kind: "human", playerId: "g-abc" },
    { kind: "bot", strategy: "hard" },
    { kind: "bot", strategy: "hard" },
    { kind: "bot", strategy: "hard" },
  ],
  moves: [],
  vacates: [],
  titles: { 0: "king", 1: "queen", 2: "third", 3: "joker" },
};

type Fake = {
  sinks: AnalyticsSinks;
  points: Array<AnalyticsEngineDataPoint>;
  puts: Array<{ key: string; body: string; metadata: unknown }>;
  logs: Array<string>;
};

function fakeSinks(options: { throwPoint?: boolean; rejectPut?: boolean } = {}): Fake {
  const points: Fake["points"] = [];
  const puts: Fake["puts"] = [];
  const logs: Array<string> = [];

  const sinks: AnalyticsSinks = {
    analytics: {
      writeDataPoint: (point) => {
        if (options.throwPoint === true) {
          throw new Error("quota");
        }

        if (point !== undefined) {
          points.push(point);
        }
      },
    },
    archive: {
      put: async (key, body, put) => {
        if (options.rejectPut === true) {
          throw new Error("r2 down");
        }

        puts.push({ key, body, metadata: put.customMetadata });

        return null;
      },
    },
    log: (event) => logs.push(event),
  };

  return { sinks, points, puts, logs };
}

describe("dataPointFor", () => {
  it("maps a human pass with an empty hand type and zero cards", () => {
    expect(dataPointFor(PASS, "room-a")).toEqual({
      indexes: ["room-a"],
      blobs: ["move", "g-abc", "pass", "", "beat", "human", "", "v1", ""],
      doubles: [2, 0, 9, 2500, 3, 11, 2, 0, 0, 0],
    });
  });

  it("maps a seat result's title and finishedBy", () => {
    expect(dataPointFor(RESULT, "room-a")).toEqual({
      indexes: ["room-a"],
      blobs: ["seat_result", "", "queen", "", "", "bot", "hard", "v1", "bot"],
      doubles: [1, 0, 0, 0, 3, 0, 2, 14, 5, 90_000],
    });
  });

  it("sends game_started, game_finished and archives nowhere", () => {
    expect(dataPointFor({ kind: "game_started" }, "room-a")).toBeNull();
    expect(dataPointFor({ kind: "royalty.game_archived", archive: ARCHIVE }, "room-a")).toBeNull();
  });
});

describe("writeSignals", () => {
  it("puts one archive per finished Game under its UTC end date", async () => {
    const fake = fakeSinks();

    await writeSignals([{ kind: "royalty.game_archived", archive: ARCHIVE }], "room-a", fake.sinks);

    expect(archiveKeyFor("room-a", ARCHIVE)).toBe("royalty/v1/2026/12/03/room-a-4.json");
    expect(fake.puts).toHaveLength(1);
    expect(fake.puts[0]?.key).toBe("royalty/v1/2026/12/03/room-a-4.json");
    expect(fake.puts[0]?.metadata).toEqual({ slug: "room-a", gameNumber: "4" });
    expect(JSON.parse(fake.puts[0]?.body ?? "{}")).toEqual({ slug: "room-a", ...ARCHIVE });
  });

  it("writes a data point per analytics signal", async () => {
    const fake = fakeSinks();

    await writeSignals([PASS, RESULT, { kind: "game_started" }], "room-a", fake.sinks);

    expect(fake.points).toHaveLength(2);
  });

  it("logs and swallows a throwing data point and a rejected put", async () => {
    const fake = fakeSinks({ throwPoint: true, rejectPut: true });

    await expect(
      writeSignals(
        [PASS, { kind: "royalty.game_archived", archive: ARCHIVE }],
        "room-a",
        fake.sinks,
      ),
    ).resolves.toBeUndefined();
    expect(fake.logs).toEqual(["analytics_write_failed", "archive_write_failed"]);
  });
});
