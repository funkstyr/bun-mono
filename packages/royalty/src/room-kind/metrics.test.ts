import { describe, expect, it } from "vitest";

import { royaltyRoomKind } from "../room";
import type { RoyaltySignal } from "../room-signals";
import { makeTestMeter } from "./_metrics-test-utils";

const ALLOWED_LABELS = new Set([
  "room.kind",
  "occupant",
  "finished_by",
  "strategy",
  "action",
  "hand_type",
  "phase",
  "title",
  "human_seats",
]);

const PASS: RoyaltySignal = {
  kind: "royalty.move",
  seat: 0,
  playerId: "g-secret",
  action: "pass",
  handType: null,
  cardCount: 0,
  phase: "beat",
  cardsLeftAfter: 9,
  decisionMs: 2500,
  gameNumber: 1,
  moveIndex: 4,
  humanSeats: 1,
};

const RESULT: RoyaltySignal = {
  kind: "royalty.seat_result",
  seat: 0,
  occupant: "human",
  finishedBy: "bot",
  playerId: "g-secret",
  strategy: null,
  title: "joker",
  moves: 3,
  passes: 1,
  gameNumber: 1,
  durationMs: 60_000,
  humanSeats: 2,
};

const LABELS = { "room.kind": "royalty" };

// The kind's metrics hook as the host calls it: once per meter, then once
// per signal with the Room's base labels.
function setup() {
  const test = makeTestMeter();
  const record = royaltyRoomKind.metrics?.(test.meter);

  if (record === undefined) {
    throw new Error("Royalty reports metrics");
  }

  const metrics = { gameSignalled: (signal: RoyaltySignal) => record(signal, LABELS) };

  return { ...test, metrics };
}

describe("Royalty instruments", () => {
  it("a pass counts a move with hand_type none", async () => {
    const { metrics, points } = setup();

    metrics.gameSignalled(PASS);

    expect(await points("royalty.moves")).toEqual([
      {
        attributes: {
          "room.kind": "royalty",
          occupant: "human",
          action: "pass",
          hand_type: "none",
          phase: "beat",
        },
        value: 1,
      },
    ]);
  });

  it("decision time is recorded in seconds", async () => {
    const { metrics, points } = setup();

    metrics.gameSignalled(PASS);

    const [point] = await points("royalty.decision.duration");

    expect(point?.value).toMatchObject({ count: 1, sum: 2.5 });
  });

  it("a seat result carries finished_by, title and human_seats", async () => {
    const { metrics, points } = setup();

    metrics.gameSignalled(RESULT);

    expect((await points("royalty.seat.results"))[0]?.attributes).toEqual({
      "room.kind": "royalty",
      occupant: "human",
      finished_by: "bot",
      strategy: "none",
      title: "joker",
      human_seats: 2,
    });
  });

  it("dealt and vacated seats are counted", async () => {
    const { metrics, points } = setup();

    metrics.gameSignalled({
      kind: "royalty.seat_dealt",
      seat: 1,
      playerId: "g-secret",
      gameNumber: 1,
      humanSeats: 2,
    });
    metrics.gameSignalled({
      kind: "royalty.seat_vacated",
      seat: 1,
      playerId: "g-secret",
      gameNumber: 1,
      moveIndex: 3,
      cardsLeft: 10,
    });

    expect((await points("royalty.seats.dealt"))[0]?.value).toBe(1);
    expect((await points("royalty.seats.vacated"))[0]?.value).toBe(1);
  });

  it("no label carries a player id or anything off the allowed list", async () => {
    const { metrics, points } = setup();

    metrics.gameSignalled(PASS);
    metrics.gameSignalled(RESULT);

    const names = ["royalty.moves", "royalty.decision.duration", "royalty.seat.results"];

    const all = (await Promise.all(names.map(points))).flat();

    for (const point of all) {
      expect(Object.keys(point.attributes).every((key) => ALLOWED_LABELS.has(key))).toBe(true);
      expect(Object.values(point.attributes)).not.toContain("g-secret");
    }
  });
});
