import { describe, expect, it } from "vitest";

import { stateSnapshotPayload } from "@projects/room-protocol/royalty";

import { ALL_SEATS, BOT_ASK_MS, BOT_RETURN_MS, finalTitles, KING_ASK_CAP } from "../engine";
import type { Card, Seat, Title } from "../engine";
import { RoyaltyTable } from "./_table-harness";
import { royaltyBotDriver } from "./bot-driver";
import { royaltyReducer } from "./reducer";
import type { RoyaltyState } from "./reducer";

// Tribute in a Room: after every Game but the first, the King and then the
// Queen ask for cards and return as many as they received, before the King
// leads the next Game.

const SEED = 1234;

const DRIVER = { random: () => 0.5, nextIntentId: () => "d" };

type Humans = Partial<Record<Title, string>>;

// Game 1 played out by bots, the Players in `humans` seated at the Seats that
// finished with those Titles, then the deal that opens the tribute.
function inTribute(humans: Humans = {}): RoyaltyTable {
  const table = new RoyaltyTable();

  table.deal(SEED);
  table.playOut();

  const titles = finalTitles(table.state.game!)!;
  const occupancy = [...table.state.occupancy];

  for (const seat of ALL_SEATS) {
    const userId = humans[titles[seat]];

    if (userId !== undefined) {
      occupancy[seat] = { kind: "human", userId, seatedAtGame: 1 };
    }
  }

  // Seated as a seat_changed would seat them, so the durable log agrees.
  table.state = {
    ...table.state,
    occupancy: [occupancy[0]!, occupancy[1]!, occupancy[2]!, occupancy[3]!],
  };
  table.events.push({
    id: "seated",
    ts: 0,
    position: 0,
    from: null,
    durable: true,
    kind: "royalty.seat_changed",
    payload: { occupancy, queue: [] },
  });
  table.deal(SEED + 1);

  return table;
}

function seatOf(table: RoyaltyTable, title: Title): Seat {
  const titles = finalTitles(table.state.game!)!;

  return ALL_SEATS.find((seat) => titles[seat] === title)!;
}

// The cards `seat` was dealt for the next Game.
function dealtTo(table: RoyaltyTable, seat: Seat): ReadonlyArray<Card> {
  return table.state.tribute!.bundle.fresh.players[seat].hand;
}

// The `n`th card `seat` was dealt.
function heldBy(table: RoyaltyTable, seat: Seat, n = 0): Card {
  return dealtTo(table, seat)[n]!;
}

function ask(table: RoyaltyTable, userId: string, card: Card) {
  return table.send({ kind: "royalty.tribute_ask", payload: { card } }, userId);
}

function giveBack(table: RoyaltyTable, userId: string, cards: ReadonlyArray<Card>) {
  return table.send({ kind: "royalty.tribute_return", payload: { cards: [...cards] } }, userId);
}

function tableFor(state: RoyaltyState, viewer: string | null) {
  return stateSnapshotPayload.assert(royaltyReducer.view?.(state, viewer)?.payload);
}

function kinds(table: RoyaltyTable, from: number): Array<string> {
  return table.events.slice(from).map((event) => event.kind);
}

describe("royaltyReducer — tribute phase", () => {
  it("the deal after Game 1 opens the tribute instead of the next Game", () => {
    const table = inTribute();
    const king = seatOf(table, "king");

    expect(table.events.at(-1)).toMatchObject({
      kind: "royalty.tribute_started",
      payload: { gameNumber: 2, seed: SEED + 1 },
    });
    expect(tableFor(table.state, null)).toMatchObject({
      phase: "tribute",
      turn: null,
      tribute: {
        role: "king",
        whoseAsk: king,
        target: seatOf(table, "joker"),
        step: "ask",
        asksUsed: 0,
        askCap: KING_ASK_CAP,
        previousAttempts: [],
      },
    });
  });

  it("an ask that hits emits tribute_asked and tribute_hit, and moves the card to the King", () => {
    const table = inTribute({ king: "alice" });
    const card = heldBy(table, seatOf(table, "joker"));
    const before = table.events.length;

    expect(ask(table, "alice", card).ok).toBe(true);
    expect(kinds(table, before)).toEqual(["royalty.tribute_asked", "royalty.tribute_hit"]);
    expect(tableFor(table.state, "alice").myHand).toContainEqual(card);
    expect(tableFor(table.state, "alice").tribute).toMatchObject({
      asksUsed: 1,
      previousAttempts: [{ ...card, hit: true }],
    });
  });

  it("an ask for a card the Joker doesn't hold emits tribute_miss", () => {
    const table = inTribute({ king: "alice" });
    const card = heldBy(table, seatOf(table, "third"));
    const before = table.events.length;

    expect(ask(table, "alice", card).ok).toBe(true);
    expect(kinds(table, before)).toEqual(["royalty.tribute_asked", "royalty.tribute_miss"]);
    expect(tableFor(table.state, "alice").tribute?.previousAttempts).toEqual([
      { ...card, hit: false },
    ]);
  });

  it("rejects an ask for a card the King already knows: their own, or a miss", () => {
    const table = inTribute({ king: "alice" });
    const missed = heldBy(table, seatOf(table, "third"));

    expect(ask(table, "alice", heldBy(table, seatOf(table, "king")))).toEqual({
      ok: false,
      reason: "card_known",
    });

    ask(table, "alice", missed);

    expect(ask(table, "alice", missed)).toEqual({ ok: false, reason: "card_known" });
  });

  it("rejects an ask from a Seat whose turn to ask it isn't", () => {
    const table = inTribute({ queen: "bob" });

    expect(ask(table, "bob", heldBy(table, seatOf(table, "third")))).toEqual({
      ok: false,
      reason: "not_your_ask",
    });
  });

  it("rejects the King's ask once their asks are used up", () => {
    const table = inTribute({ king: "alice" });
    const third = seatOf(table, "third");

    for (let n = 0; n < KING_ASK_CAP; n++) {
      ask(table, "alice", heldBy(table, third, n));
    }

    expect(ask(table, "alice", heldBy(table, third, KING_ASK_CAP))).toEqual({
      ok: false,
      reason: "no_asks_left",
    });
    expect(tableFor(table.state, null).tribute).toMatchObject({ role: "queen" });
  });

  it("the King returns as many cards as they received, and the target gets them", () => {
    const table = inTribute({ king: "alice", joker: "bob" });
    const joker = seatOf(table, "joker");
    const [mine] = dealtTo(table, seatOf(table, "king"));

    ask(table, "alice", heldBy(table, joker, 0));
    ask(table, "alice", heldBy(table, joker, 1));

    expect(tableFor(table.state, "alice").tribute).toMatchObject({
      step: "return",
      returnsRemaining: 2,
    });

    const before = table.events.length;

    expect(giveBack(table, "alice", [mine!, dealtTo(table, seatOf(table, "king"))[1]!]).ok).toBe(
      true,
    );
    expect(kinds(table, before)).toEqual(["royalty.tribute_returned"]);
    expect(tableFor(table.state, "bob").myHand).toContainEqual(mine);
    expect(tableFor(table.state, "alice").myHand).not.toContainEqual(mine);
  });

  it("rejects a return from a Seat that isn't the asker", () => {
    const table = inTribute({ king: "alice", joker: "bob" });
    const joker = seatOf(table, "joker");

    ask(table, "alice", heldBy(table, joker, 0));
    ask(table, "alice", heldBy(table, joker, 1));

    expect(giveBack(table, "bob", dealtTo(table, joker).slice(0, 2))).toEqual({
      ok: false,
      reason: "not_your_return",
    });
  });

  it("rejects returning a number of cards other than the number received", () => {
    const table = inTribute({ king: "alice" });
    const king = seatOf(table, "king");

    ask(table, "alice", heldBy(table, seatOf(table, "joker"), 0));

    for (let n = 1; n < KING_ASK_CAP; n++) {
      ask(table, "alice", heldBy(table, seatOf(table, "third"), n));
    }

    expect(tableFor(table.state, "alice").tribute).toMatchObject({ returnsRemaining: 1 });
    expect(giveBack(table, "alice", dealtTo(table, king).slice(0, 2))).toEqual({
      ok: false,
      reason: "wrong_return_count",
    });
  });

  it("rejects returning cards the asker doesn't hold", () => {
    const table = inTribute({ king: "alice" });
    const joker = seatOf(table, "joker");

    ask(table, "alice", heldBy(table, joker, 0));
    ask(table, "alice", heldBy(table, joker, 1));

    expect(giveBack(table, "alice", dealtTo(table, seatOf(table, "queen")).slice(0, 2))).toEqual({
      ok: false,
      reason: "cards_not_held",
    });
  });

  it("every Seat and Spectator sees the same attempts, while hands stay private", () => {
    const table = inTribute({ king: "alice", joker: "bob" });
    const joker = seatOf(table, "joker");

    ask(table, "alice", heldBy(table, joker, 0));
    ask(table, "alice", heldBy(table, seatOf(table, "third"), 0));

    const alice = tableFor(table.state, "alice");
    const bob = tableFor(table.state, "bob");
    const spectator = tableFor(table.state, null);

    expect(alice.tribute?.previousAttempts).toHaveLength(2);
    expect(bob.tribute).toEqual(alice.tribute);
    expect(spectator.tribute).toEqual(alice.tribute);
    expect(alice.myHand).not.toEqual(bob.myHand);
    expect(spectator.myHand).toBeNull();
    expect(spectator.seats[seatOf(table, "king")]?.cardCount).toBe(14);
    expect(spectator.seats[joker]?.cardCount).toBe(12);
  });

  it("once both tributes are done the King leads Game 2 with the cards as exchanged", () => {
    const table = inTribute();
    const king = seatOf(table, "king");

    table.stepUntil((t) => t.state.tribute === null);

    const started = table.events.at(-1)!;

    expect(started).toMatchObject({
      kind: "royalty.game_started",
      payload: { gameNumber: 2, opener: king },
    });
    expect(table.state.gameNumber).toBe(2);
    expect(table.state.game!.turn).toBe(king);
    expect(table.state.game!.players.every((player) => player.hand.length === 13)).toBe(true);
  });
});

describe("royaltyBotDriver — tribute", () => {
  it("a bot asks at solo's pace and returns at solo's per-card pace", () => {
    const table = inTribute();
    const asking = royaltyBotDriver.next(table.state, DRIVER);

    expect(asking).toMatchObject({
      delayMs: BOT_ASK_MS,
      intent: { kind: "royalty.bot_tick", payload: { action: "ask", seat: seatOf(table, "king") } },
    });

    table.stepUntil((t) => tableFor(t.state, null).tribute?.step === "return");

    const returning = royaltyBotDriver.next(table.state, DRIVER);
    const count = tableFor(table.state, null).tribute!.returnsRemaining;

    expect(returning).toMatchObject({
      delayMs: BOT_RETURN_MS * Math.max(count, 1),
      intent: { payload: { action: "return" } },
    });
  });

  it("waits on a Player whose ask it is, and takes over once they're vacated", () => {
    const table = inTribute({ king: "alice" });

    expect(royaltyBotDriver.next(table.state, DRIVER)).toBeNull();

    table.send({ kind: "royalty.vacate", payload: { userId: "alice" } });

    expect(royaltyBotDriver.next(table.state, DRIVER)).toMatchObject({
      intent: { payload: { action: "ask" } },
    });
  });

  it("rejects a bot's tribute tick for a Seat a Player holds", () => {
    const table = inTribute({ king: "alice" });
    const card = heldBy(table, seatOf(table, "joker"));

    expect(
      table.send({
        kind: "royalty.bot_tick",
        payload: { action: "ask", seat: seatOf(table, "king"), card },
      }),
    ).toEqual({ ok: false, reason: "not_a_bot_seat" });
  });
});

describe("royaltyReducer — tribute and the rest of the Room", () => {
  it("a claim during the tribute queues the Player for the next deal", () => {
    const table = inTribute();

    table.send({ kind: "royalty.claim_seat", payload: {} }, "carol");

    expect(table.state.queue).toEqual(["carol"]);
  });

  it("rejects another deal while the tribute is under way", () => {
    expect(
      inTribute().send({ kind: "royalty.bot_tick", payload: { action: "deal", seed: 9 } }),
    ).toEqual({ ok: false, reason: "tribute_in_progress" });
  });

  it("strips the seed and the returned cards before tribute events leave the server", () => {
    const table = inTribute();

    table.stepUntil((t) => t.events.some((event) => event.kind === "royalty.tribute_returned"));

    const started = table.events.find((event) => event.kind === "royalty.tribute_started")!;
    const returned = table.events.find((event) => event.kind === "royalty.tribute_returned")!;

    expect(royaltyReducer.redact?.(started).payload).toEqual({ gameNumber: 2 });
    expect(royaltyReducer.redact?.(returned).payload).not.toHaveProperty("cards");
    expect(returned.payload).toHaveProperty("cards");
  });
});

describe("royaltyReducer — rehydrating a tribute", () => {
  it("a reconnect mid-tribute restores the phase, the asker, the asks used and every attempt", () => {
    const table = inTribute({ king: "alice" });

    ask(table, "alice", heldBy(table, seatOf(table, "third")));
    ask(table, "alice", heldBy(table, seatOf(table, "joker")));

    const rebuilt = royaltyReducer.rehydrate(new RoyaltyTable().state, table.durableEvents());

    expect(tableFor(rebuilt, "alice")).toEqual(tableFor(table.state, "alice"));
    expect(tableFor(rebuilt, null).tribute).toMatchObject({
      asksUsed: 2,
      whoseAsk: seatOf(table, "king"),
    });
  });

  it("replays a finished tribute into the Game it dealt", () => {
    const table = inTribute();

    table.stepUntil((t) => t.state.tribute === null);

    const rebuilt = royaltyReducer.rehydrate(new RoyaltyTable().state, table.durableEvents());

    expect(rebuilt.game).toEqual(table.state.game);
    expect(rebuilt.tribute).toBeNull();
  });

  it("ignores a Game start whose tribute was pruned from the log, rather than deal it unexchanged", () => {
    const table = inTribute();

    table.stepUntil((t) => t.state.tribute === null);

    const tail = table
      .durableEvents()
      .filter((event) => !event.kind.startsWith("royalty.tribute_"));

    const rebuilt = royaltyReducer.rehydrate(new RoyaltyTable().state, tail);

    expect(table.events.at(-1)?.payload).toMatchObject({ afterTribute: true });
    expect(rebuilt.gameNumber).toBe(1);
  });
});
