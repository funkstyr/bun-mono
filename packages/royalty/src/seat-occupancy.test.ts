import { describe, expect, it } from "vitest";

import {
  allBotOccupancy,
  claimSeat,
  findHumanSeat,
  protectedGames,
  releaseSeat,
  rotationViewer,
  seatAtDeal,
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

// A human Seat first dealt into Game `seatedAtGame` (1 = an opener).
function human(userId: string, seatedAtGame = 1) {
  return { kind: "human", userId, seatedAtGame } as const;
}

// The next Game to be dealt is Game 1 (lobby) / Game 2 is being played.
const lobby = { gameInProgress: false, nextGame: 1 } as const;
const midGame = { gameInProgress: true, nextGame: 2 } as const;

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
  it("a Player who sits between Games is first dealt into the next Game", () => {
    const next = expectOk(
      claimSeat(seating([human("a"), bot, bot, bot]), "b", { gameInProgress: false, nextGame: 4 }),
    );

    expect(next.occupancy[1]).toEqual(human("b", 4));
  });

  it("between Games, takes the lowest bot Seat at once", () => {
    const next = expectOk(claimSeat(seating([human("alice"), bot, bot, bot]), "bob", lobby));

    expect(next.occupancy).toEqual([human("alice"), human("bob"), bot, bot]);
    expect(next.queue).toEqual([]);
  });

  it("mid-Game, queues the Player instead of handing them a bot's cards", () => {
    const next = expectOk(claimSeat(seating(allBotOccupancy()), "bob", midGame));

    expect(next.occupancy).toEqual(allBotOccupancy());
    expect(next.queue).toEqual(["bob"]);
  });

  it("refuses a second claim from a seated or queued Player", () => {
    expect(claimSeat(seating([human("alice"), bot, bot, bot]), "alice", lobby)).toEqual({
      ok: false,
      reason: "already_seated",
    });
    expect(claimSeat(seating(allBotOccupancy(), ["bob"]), "bob", midGame)).toEqual({
      ok: false,
      reason: "already_queued",
    });
  });

  it("queues a Player behind a table where every Seat is human", () => {
    const full = seating([human("a"), human("b"), human("c"), human("d")]);

    expect(expectOk(claimSeat(full, "z", lobby))).toEqual({ ...full, queue: ["z"] });
    expect(expectOk(claimSeat(full, "z", midGame))).toEqual({ ...full, queue: ["z"] });
  });

  it("between Games, queues a Player whose only bot Seat is already spoken for", () => {
    const spoken = seating([human("a"), human("b"), human("c"), bot], ["e"]);

    expect(expectOk(claimSeat(spoken, "z", lobby))).toEqual({ ...spoken, queue: ["e", "z"] });
  });

  it("refuses a claim once the queue holds its cap of 8", () => {
    const eight = ["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8"];
    const full = seating([human("a"), human("b"), human("c"), human("d")], eight);

    expect(claimSeat(full, "z", lobby)).toEqual({ ok: false, reason: "queue_full" });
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

// The table after Game `gameNumber`, whose Joker sat in `joker`.
function after(gameNumber: number, joker: 0 | 1 | 2 | 3 | null = 3) {
  return { gameNumber, joker };
}

const fourHumans = [human("a"), human("b"), human("c"), human("d")] as const;

describe("seatAtDeal", () => {
  it("seats queued Players in bot Seats, oldest claim first, dealt into the next Game", () => {
    const { seating: next, rotation } = seatAtDeal(
      seating([human("a"), bot, bot, bot], ["b", "c"]),
      after(2),
    );

    expect(next.occupancy).toEqual([human("a"), human("b", 3), human("c", 3), bot]);
    expect(next.queue).toEqual([]);
    expect(rotation).toBeNull();
  });

  it("leaves a table with an empty queue untouched", () => {
    const start = seating([...fourHumans]);

    expect(seatAtDeal(start, after(5)).seating).toBe(start);
  });

  it("rotates the last Game's Joker out for the longest-waiting Player", () => {
    const start = seating([...fourHumans], ["e", "f"]);
    const { seating: next, rotation } = seatAtDeal(start, after(2, 1));

    expect(next.occupancy).toEqual([human("a"), human("e", 3), human("c"), human("d")]);
    expect(next.queue).toEqual(["f", "b"]);
    expect(rotation).toEqual({ seat: 1, out: "b", in: "e" });
  });

  it("keeps the openers through Game 1: its Joker isn't rotated out", () => {
    const start = seating([...fourHumans], ["e"]);

    expect(seatAtDeal(start, after(1)).seating).toBe(start);
    expect(seatAtDeal(start, after(2)).rotation).toEqual({ seat: 3, out: "d", in: "e" });
  });

  it("a Joker in their first Game in the Seat keeps it, and nobody else leaves", () => {
    const start = seating([human("a"), human("b"), human("c"), human("e", 5)], ["f"]);

    expect(seatAtDeal(start, after(5)).seating).toBe(start);
    expect(seatAtDeal(start, after(6)).rotation).toEqual({ seat: 3, out: "e", in: "f" });
  });

  it("fills a bot Seat from the queue instead of rotating anyone", () => {
    const start = seating([human("a"), human("b"), human("c"), bot], ["e", "f"]);
    const { seating: next, rotation } = seatAtDeal(start, after(4, 0));

    expect(next.occupancy).toEqual([human("a"), human("b"), human("c"), human("e", 5)]);
    expect(next.queue).toEqual(["f"]);
    expect(rotation).toBeNull();
  });

  it("rotates at most one Seat per deal and never grows the queue", () => {
    const eight = ["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8"];
    const { seating: next } = seatAtDeal(seating([...fourHumans], eight), after(3, 2));

    expect(next.queue).toHaveLength(8);
    expect(next.occupancy.filter((slot, n) => slot !== fourHumans[n])).toHaveLength(1);
  });

  it("before the first deal there's no Joker, so nobody rotates", () => {
    const start = seating([...fourHumans], ["e"]);

    expect(seatAtDeal(start, after(0, null)).seating).toBe(start);
  });
});

describe("protectedGames", () => {
  it("counts the Games, from this one on, whose Joker finish can't rotate the Seat out", () => {
    expect(protectedGames(human("a", 1), 1)).toBe(1);
    expect(protectedGames(human("a", 1), 2)).toBe(0);
    expect(protectedGames(human("e", 5), 5)).toBe(1);
    expect(protectedGames(human("e", 5), 9)).toBe(0);
    expect(protectedGames(bot, 1)).toBe(0);
  });
});

describe("rotationViewer", () => {
  const rotation = { seat: 1, out: "b", in: "e" } as const;

  it("is in for the Player who took the Seat", () => {
    expect(rotationViewer(rotation, "e")).toBe("in");
  });

  it("is out for the Player who gave it up", () => {
    expect(rotationViewer(rotation, "b")).toBe("out");
  });

  it("is other for anyone else, Spectators included", () => {
    expect(rotationViewer(rotation, "c")).toBe("other");
    expect(rotationViewer(rotation, null)).toBe("other");
  });
});
