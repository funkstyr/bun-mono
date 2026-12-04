import { type } from "arktype";
import { describe, expect, it } from "vitest";

import {
  botTickPayload,
  gameEndedPayload,
  gameStartedPayload,
  handPlayedPayload,
  playHandPayload,
  seatChangedPayload,
  stateSnapshotPayload,
  tributeAskedPayload,
  tributeAskPayload,
  tributeReturnedPayload,
  tributeReturnPayload,
  tributeStartedPayload,
  vacatePayload,
} from "./royalty";

const threeOfClubs = { rank: 3, suit: "C" } as const;

function validTable() {
  return {
    phase: "playing",
    gameNumber: 1,
    turn: 2,
    seats: [0, 1, 2, 3].map((seat) => ({
      seat,
      occupant: { kind: "bot", strategy: "hard" },
      cardCount: 13,
      finished: false,
      passed: false,
    })),
    top: { type: "single", cards: [threeOfClubs] },
    lastPlayer: 1,
    log: [
      { tick: 0, seat: 1, action: "play", hand: { type: "single", cards: [threeOfClubs] } },
      { tick: 1, seat: 2, action: "pass" },
    ],
    titles: null,
    mySeat: null,
    myHand: null,
  };
}

describe("royalty payloads", () => {
  it("accepts each bot_tick action", () => {
    expect(botTickPayload({ action: "deal", seed: 42 })).toEqual({ action: "deal", seed: 42 });
    expect(botTickPayload({ action: "pass", seat: 3 })).toEqual({ action: "pass", seat: 3 });
    expect(botTickPayload({ action: "play", seat: 0, cards: [threeOfClubs] })).toEqual({
      action: "play",
      seat: 0,
      cards: [threeOfClubs],
    });
  });

  it("rejects a bot_tick play with no cards or a seat off the table", () => {
    expect(botTickPayload({ action: "play", seat: 0, cards: [] })).toBeInstanceOf(type.errors);
    expect(botTickPayload({ action: "pass", seat: 4 })).toBeInstanceOf(type.errors);
  });

  it("rejects a card with an unknown rank or suit", () => {
    const bad = { seat: 0, hand: { type: "single", cards: [{ rank: 1, suit: "C" }] } };

    expect(handPlayedPayload(bad)).toBeInstanceOf(type.errors);
    expect(
      handPlayedPayload({ seat: 0, hand: { type: "single", cards: [{ rank: "J", suit: "X" }] } }),
    ).toBeInstanceOf(type.errors);
  });

  it("game_started's seed is optional, so the wire copy can omit it", () => {
    expect(gameStartedPayload({ gameNumber: 1, opener: 2 })).toEqual({ gameNumber: 1, opener: 2 });
    expect(gameStartedPayload({ gameNumber: 1, opener: 2, seed: 7 })).toEqual({
      gameNumber: 1,
      opener: 2,
      seed: 7,
    });
  });

  it("game_started may say it was dealt after a tribute", () => {
    expect(gameStartedPayload({ gameNumber: 2, opener: 1, afterTribute: true })).not.toBeInstanceOf(
      type.errors,
    );
    expect(gameStartedPayload({ gameNumber: 2, opener: 1, afterTribute: false })).toBeInstanceOf(
      type.errors,
    );
  });

  it("game_ended carries a Title for every seat", () => {
    const titles = { 0: "king", 1: "queen", 2: "third", 3: "joker" };

    expect(gameEndedPayload({ gameNumber: 1, titles })).toEqual({ gameNumber: 1, titles });
    expect(gameEndedPayload({ gameNumber: 1, titles: { 0: "king" } })).toBeInstanceOf(type.errors);
  });

  it("accepts a full table view", () => {
    const table = validTable();

    expect(stateSnapshotPayload(table)).toEqual(table);
  });

  it("rejects a table without exactly four seats", () => {
    const table = { ...validTable(), seats: validTable().seats.slice(0, 3) };

    expect(stateSnapshotPayload(table)).toBeInstanceOf(type.errors);
  });
});

describe("royalty Player intents", () => {
  it("play_hand carries 1 to 13 cards and nothing about the Seat", () => {
    expect(playHandPayload({ cards: [threeOfClubs] })).toEqual({ cards: [threeOfClubs] });
    expect(playHandPayload({ cards: [] })).toBeInstanceOf(type.errors);
    expect(
      playHandPayload({ cards: Array.from({ length: 14 }, () => threeOfClubs) }),
    ).toBeInstanceOf(type.errors);
  });

  it("vacate names the Player whose Seat is freed", () => {
    expect(vacatePayload({ userId: "g-1" })).toEqual({ userId: "g-1" });
    expect(vacatePayload({ userId: "" })).toBeInstanceOf(type.errors);
  });

  it("seat_changed carries all four Seats and the queue", () => {
    const occupancy = [
      { kind: "human", userId: "g-1" },
      { kind: "bot", strategy: "hard" },
      { kind: "bot", strategy: "hard" },
      { kind: "bot", strategy: "hard" },
    ];

    expect(seatChangedPayload({ occupancy, queue: ["g-2"] })).toEqual({
      occupancy,
      queue: ["g-2"],
    });
    expect(seatChangedPayload({ occupancy: occupancy.slice(1), queue: [] })).toBeInstanceOf(
      type.errors,
    );
  });

  it("seat_changed may record a Rotation and when each human was seated", () => {
    const occupancy = [
      { kind: "human", userId: "g-1", seatedAtGame: 1 },
      { kind: "human", userId: "g-5", seatedAtGame: 3 },
      { kind: "human", userId: "g-3", seatedAtGame: 1 },
      { kind: "human", userId: "g-4", seatedAtGame: 1 },
    ];

    const rotation = { seat: 1, out: "g-2", in: "g-5" };

    expect(seatChangedPayload({ occupancy, queue: ["g-2"], rotation })).not.toBeInstanceOf(
      type.errors,
    );
    expect(
      seatChangedPayload({ occupancy, queue: [], rotation: { ...rotation, seat: 4 } }),
    ).toBeInstanceOf(type.errors);
  });

  it("a Table may carry the queue, and still parses without one", () => {
    expect(stateSnapshotPayload({ ...validTable(), queued: true, waiting: 1 })).not.toBeInstanceOf(
      type.errors,
    );
    expect(stateSnapshotPayload(validTable())).not.toBeInstanceOf(type.errors);
  });

  it("a Table may say how each Seat is protected and what Rotation this deal made", () => {
    const table = validTable();
    const seats = table.seats.map((seat) => ({ ...seat, protectedGames: 1 }));

    expect(
      stateSnapshotPayload({ ...table, seats, rotation: { seat: 2, viewer: "out" } }),
    ).not.toBeInstanceOf(type.errors);
    expect(stateSnapshotPayload({ ...table, rotation: null })).not.toBeInstanceOf(type.errors);
    expect(
      stateSnapshotPayload({ ...table, rotation: { seat: 2, viewer: "nobody" } }),
    ).toBeInstanceOf(type.errors);
  });

  it("a queue position starts at 1, or is null for a viewer who isn't queued", () => {
    expect(at(1)).not.toBeInstanceOf(type.errors);
    expect(at(null)).not.toBeInstanceOf(type.errors);
    expect(at(0)).toBeInstanceOf(type.errors);
  });
});

function at(queuePosition: number | null) {
  return stateSnapshotPayload({ ...validTable(), queuePosition });
}

function tributeTable() {
  return {
    ...validTable(),
    phase: "tribute",
    turn: null,
    tribute: {
      role: "king",
      whoseAsk: 0,
      target: 3,
      step: "ask",
      asksUsed: 2,
      askCap: 4,
      cardsToReceive: 2,
      returnsRemaining: 2,
      previousAttempts: [
        { rank: "2", suit: "H", hit: false },
        { rank: "A", suit: "S", hit: true },
      ],
    },
  };
}

describe("royalty tribute", () => {
  it("an ask names one card; a return carries up to two", () => {
    expect(tributeAskPayload({ card: threeOfClubs })).toEqual({ card: threeOfClubs });
    expect(tributeReturnPayload({ cards: [] })).toEqual({ cards: [] });
    expect(
      tributeReturnPayload({ cards: [threeOfClubs, threeOfClubs, threeOfClubs] }),
    ).toBeInstanceOf(type.errors);
  });

  it("bots ask and return through bot_tick too", () => {
    expect(botTickPayload({ action: "ask", seat: 0, card: threeOfClubs })).not.toBeInstanceOf(
      type.errors,
    );
    expect(botTickPayload({ action: "return", seat: 0, cards: [] })).not.toBeInstanceOf(
      type.errors,
    );
  });

  it("tribute_started's seed and tribute_returned's cards are optional, so the wire copy can omit them", () => {
    expect(tributeStartedPayload({ gameNumber: 2 })).toEqual({ gameNumber: 2 });

    const returned = { role: "queen", seat: 1, target: 2, count: 1 };

    expect(tributeReturnedPayload(returned)).toEqual(returned);
    expect(tributeReturnedPayload({ ...returned, cards: [threeOfClubs] })).not.toBeInstanceOf(
      type.errors,
    );
  });

  it("an attempt says who asked whom, for which card, in which tribute", () => {
    const asked = { role: "king", seat: 0, target: 3, card: threeOfClubs };

    expect(tributeAskedPayload(asked)).toEqual(asked);
    expect(tributeAskedPayload({ ...asked, role: "joker" })).toBeInstanceOf(type.errors);
  });

  it("a Table in the tribute phase carries who asks, the asks used and every attempt", () => {
    const table = tributeTable();

    expect(stateSnapshotPayload(table)).toEqual(table);
    expect(stateSnapshotPayload({ ...table, tribute: null })).not.toBeInstanceOf(type.errors);
  });
});
