import { describe, expect, it } from "vitest";

import {
  allBotOccupancy,
  claimSeat,
  findHumanSeat,
  releaseSeat,
  seatQueued,
} from "./seat-occupancy";
import type { Occupancy, Seating, SeatingResult } from "./seat-occupancy";

describe("seat occupancy", () => {
  it("a new Room's four seats are all hard bots", () => {
    expect(allBotOccupancy()).toEqual([
      { kind: "bot", strategy: "hard" },
      { kind: "bot", strategy: "hard" },
      { kind: "bot", strategy: "hard" },
      { kind: "bot", strategy: "hard" },
    ]);
  });

  it("an all-bot table has no human seat for anyone", () => {
    expect(findHumanSeat(allBotOccupancy(), "alice")).toBeNull();
  });

  it("finds the seat a human holds", () => {
    const occupancy: Occupancy = [
      { kind: "bot", strategy: "hard" },
      { kind: "bot", strategy: "hard" },
      { kind: "human", userId: "alice" },
      { kind: "bot", strategy: "easy" },
    ];

    expect(findHumanSeat(occupancy, "alice")).toBe(2);
    expect(findHumanSeat(occupancy, "bob")).toBeNull();
  });
});

const bot = { kind: "bot", strategy: "hard" } as const;

function human(userId: string) {
  return { kind: "human", userId } as const;
}

function seating(occupancy: Occupancy, queue: Array<string> = []): Seating {
  return { occupancy, queue };
}

function expectOk(result: SeatingResult): Seating {
  if (!result.ok) {
    throw new Error(result.reason);
  }

  return result.seating;
}

describe("claimSeat", () => {
  it("between Games, takes the lowest bot Seat at once", () => {
    const next = expectOk(claimSeat(seating([human("alice"), bot, bot, bot]), "bob", false));

    expect(next.occupancy).toEqual([human("alice"), human("bob"), bot, bot]);
    expect(next.queue).toEqual([]);
  });

  it("mid-Game, queues the Player instead of handing them a bot's cards", () => {
    const next = expectOk(claimSeat(seating(allBotOccupancy()), "bob", true));

    expect(next.occupancy).toEqual(allBotOccupancy());
    expect(next.queue).toEqual(["bob"]);
  });

  it("refuses a second claim from a seated or queued Player", () => {
    expect(claimSeat(seating([human("alice"), bot, bot, bot]), "alice", false)).toEqual({
      ok: false,
      reason: "already_seated",
    });
    expect(claimSeat(seating(allBotOccupancy(), ["bob"]), "bob", true)).toEqual({
      ok: false,
      reason: "already_queued",
    });
  });

  it("queues a Player behind a table where every Seat is human", () => {
    const full = seating([human("a"), human("b"), human("c"), human("d")]);

    expect(expectOk(claimSeat(full, "z", false))).toEqual({ ...full, queue: ["z"] });
    expect(expectOk(claimSeat(full, "z", true))).toEqual({ ...full, queue: ["z"] });
  });

  it("between Games, queues a Player whose only bot Seat is already spoken for", () => {
    const spoken = seating([human("a"), human("b"), human("c"), bot], ["e"]);

    expect(expectOk(claimSeat(spoken, "z", false))).toEqual({ ...spoken, queue: ["e", "z"] });
  });

  it("refuses a claim once the queue holds its cap of 8", () => {
    const eight = ["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8"];
    const full = seating([human("a"), human("b"), human("c"), human("d")], eight);

    expect(claimSeat(full, "z", false)).toEqual({ ok: false, reason: "queue_full" });
  });
});

describe("releaseSeat", () => {
  it("hands a held Seat back to a bot", () => {
    const next = expectOk(releaseSeat(seating([bot, human("alice"), bot, bot]), "alice"));

    expect(next.occupancy).toEqual(allBotOccupancy());
  });

  it("takes a queued Player out of the queue", () => {
    expect(expectOk(releaseSeat(seating(allBotOccupancy(), ["a", "b"]), "a")).queue).toEqual(["b"]);
  });

  it("refuses a Player with no Seat and no queue spot", () => {
    expect(releaseSeat(seating(allBotOccupancy()), "alice")).toEqual({
      ok: false,
      reason: "not_seated",
    });
  });
});

describe("seatQueued", () => {
  it("seats queued Players in bot Seats, oldest claim first", () => {
    const next = seatQueued(seating([human("a"), bot, bot, bot], ["b", "c"]));

    expect(next.occupancy).toEqual([human("a"), human("b"), human("c"), bot]);
    expect(next.queue).toEqual([]);
  });

  it("leaves a table with an empty queue as it was", () => {
    const start = seating([human("a"), bot, bot, bot]);

    expect(seatQueued(start)).toEqual(start);
  });
});
