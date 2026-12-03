import { describe, expect, it } from "vitest";

import type { ReducerContext } from "@projects/room-protocol/room-kind";
import { stateSnapshotPayload } from "@projects/room-protocol/royalty";
import { dealGame, enumerateLegalPlays, gameIsOver } from "@projects/royalty/engine";
import type { Card } from "@projects/royalty/engine";

import { makeIdCounter, makeRoom } from "./_room-actor-test-utils";
import { royaltyBotDriver } from "./bot-driver";
import { royaltyReducer } from "./royalty-reducer";
import type { RoyaltyEvent, RoyaltyIntent, RoyaltyState } from "./royalty-reducer";

// Human Players in a Royalty Room: the lobby, Seat claims and the queue,
// and every move a Player sends going through the same rules as a bot's.

function ctx(fromUserId: string): ReducerContext {
  return { now: () => 100, nextEventId: makeIdCounter(), fromUserId };
}

function fresh(): RoyaltyState {
  return royaltyReducer.initialState({ ...makeRoom(), kind: "royalty" });
}

type Step = { state: RoyaltyState; events: Array<RoyaltyEvent> };

function apply(step: Step, intent: RoyaltyIntent, from: string): Step {
  const result = royaltyReducer.handle(step.state, intent, ctx(from));

  if (!result.ok) {
    throw new Error(`${intent.kind} rejected: ${result.reason}`);
  }

  return { state: result.state, events: [...step.events, ...result.emit] };
}

function attempt(state: RoyaltyState, intent: RoyaltyIntent, from: string) {
  return royaltyReducer.handle(state, intent, ctx(from));
}

// Runs the bot driver until it's a human Seat's turn or the Game is decided.
function botsUntilHuman(step: Step): Step {
  let current = step;

  for (let n = 0; n < 500; n++) {
    if (current.state.game !== null && gameIsOver(current.state.game)) {
      return current;
    }

    const next = royaltyBotDriver.next(current.state, {
      random: () => 0.5,
      nextIntentId: () => "t",
    });

    if (next === null) {
      return current;
    }

    current = apply(current, next.intent, "system");
  }

  throw new Error("driver never stopped");
}

const claim: RoyaltyIntent = { kind: "royalty.claim_seat", payload: {}, intentId: "i" };
const start: RoyaltyIntent = { kind: "royalty.start", payload: {}, intentId: "i" };
const pass: RoyaltyIntent = { kind: "royalty.pass", payload: {}, intentId: "i" };
const release: RoyaltyIntent = { kind: "royalty.release_seat", payload: {}, intentId: "i" };

function play(cards: ReadonlyArray<Card>): RoyaltyIntent {
  return { kind: "royalty.play_hand", payload: { cards: [...cards] }, intentId: "i" };
}

function deal(seed: number): RoyaltyIntent {
  return { kind: "royalty.bot_tick", payload: { action: "deal", seed }, intentId: "i" };
}

function vacate(userId: string): RoyaltyIntent {
  return { kind: "royalty.vacate", payload: { userId }, intentId: "i" };
}

// A deal where Seat 0 holds the 3 of clubs, so Alice leads Game 1.
const ALICE_LEADS = Array.from({ length: 200 }, (_, seed) => seed).find(
  (seed) => dealGame(seed, "three-of-clubs-holder").turn === 0,
)!;

// Alice sits in the lobby and starts; the deal makes her lead the first Trick.
function aliceToMove(): Step {
  let step: Step = { state: fresh(), events: [] };
  step = apply(step, claim, "alice");
  step = apply(step, start, "alice");

  return apply(step, deal(ALICE_LEADS), "system");
}

// Alice plays her lowest legal Hand (or passes) whenever it's her turn.
function playGameOut(from: Step): Step {
  let step = from;

  for (let n = 0; n < 500 && !gameIsOver(step.state.game!); n++) {
    const game = step.state.game!;

    if (game.turn === 0) {
      const [hand] = enumerateLegalPlays(game.players[0].hand, game.trick.top);
      step =
        hand === undefined ? apply(step, pass, "alice") : apply(step, play(hand.cards), "alice");
    }

    step = botsUntilHuman(step);
  }

  return step;
}

function tableFor(state: RoyaltyState, viewer: string | null) {
  return stateSnapshotPayload.assert(royaltyReducer.view?.(state, viewer)?.payload);
}

describe("royaltyReducer — lobby and Seats", () => {
  it("a Room opens in a lobby: the driver deals nothing until someone starts it", () => {
    const step = apply({ state: fresh(), events: [] }, claim, "alice");

    expect(
      royaltyBotDriver.next(step.state, { random: () => 0.5, nextIntentId: () => "t" }),
    ).toBeNull();

    const started = apply(step, start, "alice");

    expect(started.events.at(-1)).toMatchObject({ kind: "royalty.started", from: "alice" });
    expect(attempt(started.state, start, "alice")).toEqual({
      ok: false,
      reason: "already_started",
    });
  });

  it("claiming in the lobby seats the Player at once and tells everyone", () => {
    const step = apply({ state: fresh(), events: [] }, claim, "alice");

    expect(step.events).toEqual([
      expect.objectContaining({
        kind: "royalty.seat_changed",
        durable: true,
        payload: {
          occupancy: [
            { kind: "human", userId: "alice", seatedAtGame: 1 },
            { kind: "bot", strategy: "hard" },
            { kind: "bot", strategy: "hard" },
            { kind: "bot", strategy: "hard" },
          ],
          queue: [],
        },
      }),
    ]);
    expect(tableFor(step.state, "alice").mySeat).toBe(0);
  });

  it("claiming mid-Game queues the Player, who is seated at the next deal", () => {
    const queued = apply(aliceToMove(), claim, "bob");

    expect(queued.state.queue).toEqual(["bob"]);
    expect(tableFor(queued.state, "bob")).toMatchObject({ mySeat: null, queued: true, waiting: 1 });

    const ended = playGameOut(queued);
    const next = apply({ state: ended.state, events: [] }, deal(9), "system");

    expect(next.events.map((e) => e.kind)).toEqual([
      "royalty.seat_changed",
      "royalty.game_started",
    ]);
    expect(next.state.queue).toEqual([]);
    expect(tableFor(next.state, "bob").mySeat).not.toBeNull();
  });

  it("releasing hands the Seat back to a bot, which plays on from there", () => {
    const step = aliceToMove();
    const released = apply(step, release, "alice");

    expect(released.state.occupancy.every((slot) => slot.kind === "bot")).toBe(true);
    expect(
      royaltyBotDriver.next(released.state, { random: () => 0.5, nextIntentId: () => "t" }),
    ).not.toBeNull();
  });

  it("vacate frees a gone Player's Seat as the Room, not as them", () => {
    const step = aliceToMove();
    const vacated = apply(step, vacate("alice"), "system");

    expect(vacated.events.at(-1)).toMatchObject({ kind: "royalty.seat_changed", from: null });
    expect(attempt(step.state, vacate("zed"), "system")).toEqual({
      ok: false,
      reason: "not_seated",
    });
  });

  it("queues a fifth Player behind a full table and tells them their place", () => {
    const step = apply(fullTable(), claim, "e");

    expect(step.events.at(-1)).toMatchObject({
      kind: "royalty.seat_changed",
      payload: { queue: ["e"] },
    });
    expect(tableFor(step.state, "e")).toMatchObject({
      mySeat: null,
      queued: true,
      queuePosition: 1,
    });
    expect(tableFor(step.state, "a").queuePosition).toBeNull();
    expect(tableFor(step.state, null).queuePosition).toBeNull();
  });

  it("refuses a claim once 8 Players are queued", () => {
    let step = fullTable();

    for (const id of ["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8"]) {
      step = apply(step, claim, id);
    }

    expect(tableFor(step.state, "q8").queuePosition).toBe(8);
    expect(attempt(step.state, claim, "z")).toEqual({ ok: false, reason: "queue_full" });
  });

  it("a Player who leaves the queue and claims again goes to the back", () => {
    let step = fullTable();
    step = apply(step, claim, "e");
    step = apply(step, claim, "f");
    step = apply(step, release, "e");
    step = apply(step, claim, "e");

    expect(step.state.queue).toEqual(["f", "e"]);
  });

  it("vacate takes a gone Player out of the queue", () => {
    const step = apply(apply(fullTable(), claim, "e"), vacate("e"), "system");

    expect(step.state.queue).toEqual([]);
  });

  it("when a seated Player leaves, the front of the queue takes that Seat at the next deal", () => {
    let step = fullTable();
    step = apply(step, claim, "e");
    step = apply(step, release, "b");
    step = apply(step, start, "a");
    step = apply(step, deal(3), "system");

    expect(step.state.occupancy[1]).toEqual({ kind: "human", userId: "e", seatedAtGame: 1 });
    expect(step.state.queue).toEqual([]);
  });

  it("rehydrating from the durable log reproduces the queue", () => {
    let step = fullTable();
    step = apply(step, claim, "e");
    step = apply(step, claim, "f");

    const rebuilt = royaltyReducer.rehydrate(fresh(), step.events);

    expect(rebuilt.queue).toEqual(["e", "f"]);
    expect(rebuilt.occupancy).toEqual(step.state.occupancy);
  });
});

// Four Players sit in the lobby: every Seat is human.
function fullTable(): Step {
  let step: Step = { state: fresh(), events: [] };

  for (const id of ["a", "b", "c", "d"]) {
    step = apply(step, claim, id);
  }

  return step;
}

describe("royaltyReducer — a Player's moves", () => {
  it("the driver waits on a human Seat: it's Alice's turn, not a bot's", () => {
    const step = aliceToMove();

    expect(step.state.game!.turn).toBe(0);
    expect(
      royaltyBotDriver.next(step.state, { random: () => 0.5, nextIntentId: () => "t" }),
    ).toBeNull();
  });

  it("a legal Hand from the Player to move is played, and only their Table shows their cards", () => {
    const step = aliceToMove();
    const game = step.state.game!;
    const [hand] = enumerateLegalPlays(game.players[0].hand, game.trick.top);
    const played = apply(step, play(hand!.cards), "alice");

    expect(played.events.at(-1)).toMatchObject({
      kind: "royalty.hand_played",
      from: "alice",
      payload: { seat: 0, hand: { type: hand!.type } },
    });

    const alice = tableFor(played.state, "alice");
    const spectator = tableFor(played.state, null);

    expect(alice.myHand).toHaveLength(13 - hand!.cards.length);
    expect(spectator.myHand).toBeNull();
    expect(spectator.seats[0]!.cardCount).toBe(13 - hand!.cards.length);
  });

  it("refuses a move from someone without a Seat, or out of turn", () => {
    const step = aliceToMove();

    expect(attempt(step.state, pass, "mallory")).toEqual({ ok: false, reason: "not_seated" });

    const led = apply(step, play([step.state.game!.players[0].hand[0]!]), "alice");

    expect(attempt(led.state, pass, "alice")).toEqual({
      ok: false,
      reason: "not_your_turn",
    });
  });

  it("refuses cards that aren't a Hand, cards Alice doesn't hold, and a pass on her own lead", () => {
    const step = aliceToMove();
    const game = step.state.game!;
    const hand = game.players[0].hand;
    const notHers = game.players[1].hand[0]!;

    expect(attempt(step.state, play([hand[0]!, hand.at(-1)!]), "alice")).toEqual({
      ok: false,
      reason: "illegal_hand",
    });
    expect(attempt(step.state, play([notHers]), "alice")).toEqual({
      ok: false,
      reason: "illegal_move",
    });

    expect(attempt(step.state, pass, "alice")).toEqual({ ok: false, reason: "cannot_pass_lead" });
  });

  it("refuses a Hand that doesn't beat the top one", () => {
    const { state } = aliceToMove();
    const game = state.game!;
    const twoOfHearts: Card = { rank: "2", suit: "H" };
    const top = { type: "single", cards: [twoOfHearts] } as const;

    const topped = {
      ...state,
      game: { ...game, trick: { ...game.trick, top, lastPlayer: 1 as const } },
    };

    expect(attempt(topped, play([game.players[0].hand[0]!]), "alice")).toEqual({
      ok: false,
      reason: "illegal_move",
    });
  });

  it("a Player and three bots play a whole Game to the end", () => {
    const step = playGameOut(aliceToMove());

    expect(gameIsOver(step.state.game!)).toBe(true);
    expect(step.events.some((e) => e.kind === "royalty.game_ended")).toBe(true);
  });
});

describe("royaltyReducer — replaying human play", () => {
  it("rebuilds Seats, the lobby and the Game from durable events", () => {
    const step = aliceToMove();
    const game = step.state.game!;
    const [hand] = enumerateLegalPlays(game.players[0].hand, game.trick.top);
    const played = apply(step, play(hand!.cards), "alice");

    const rebuilt = royaltyReducer.rehydrate(fresh(), played.events);

    expect(rebuilt).toEqual(played.state);
  });
});
