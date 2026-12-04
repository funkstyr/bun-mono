import { describe, expect, it } from "vitest";

import type { ReducerContext } from "@projects/room-protocol/room-kind";
import { gameEndedPayload } from "@projects/room-protocol/royalty";

import { ALL_SEATS, dealGame, gameIsOver } from "../engine";
import type { Card } from "../engine";
import { makeIdCounter, makeRoom } from "./_room-test-utils";
import { royaltyBotDriver } from "./bot-driver";
import { royaltyReducer } from "./reducer";
import type { RoyaltyEvent, RoyaltyIntent, RoyaltyState } from "./reducer";

const SEED = 1234;

function ctx(fromUserId = "system"): ReducerContext {
  return { now: () => 100, nextEventId: makeIdCounter(), fromUserId };
}

function tick(payload: RoyaltyIntent["payload"], intentId = "t-1"): RoyaltyIntent {
  return { kind: "royalty.bot_tick", payload, intentId };
}

function fresh(): RoyaltyState {
  return royaltyReducer.initialState({ ...makeRoom(), kind: "royalty" });
}

// A reducer state and the events that led to it.
type Step = { state: RoyaltyState; events: Array<RoyaltyEvent> };

function dealt(): Step {
  const result = royaltyReducer.handle(fresh(), tick({ action: "deal", seed: SEED }), ctx());

  if (!result.ok) {
    throw new Error(result.reason);
  }

  return { state: result.state, events: result.emit };
}

function lowestCard(state: RoyaltyState): Card {
  const game = state.game!;

  return game.players[game.turn].hand[0]!;
}

// Feeds the bot driver's chosen ticks back into the reducer until `stop`
// says so, collecting every event — a whole Game with no timers involved.
// Every Seat is a bot's, so the driver deals no next Game: the test deals it.
function playOut(start: RoyaltyState, stop: (events: Array<RoyaltyEvent>) => boolean): Step {
  let state = start;
  const events: Array<RoyaltyEvent> = [];
  let n = 0;

  while (!stop(events)) {
    const between = state.game !== null && gameIsOver(state.game) && state.tribute === null;

    const next = between
      ? { intent: tick({ action: "deal", seed: SEED + n }, `t-${n}`) }
      : royaltyBotDriver.next(state, { random: () => 0.5, nextIntentId: () => `t-${n}` });

    if (next === null) {
      throw new Error("driver stalled");
    }

    const result = royaltyReducer.handle(state, next.intent, ctx());

    if (!result.ok) {
      throw new Error(`driver tick rejected: ${result.reason}`);
    }

    state = result.state;
    events.push(...result.emit);
    n += 1;
  }

  return { state, events };
}

describe("royaltyReducer — dealing", () => {
  it("a new Room has four bot seats and no Game yet", () => {
    const state = fresh();

    expect(state.game).toBeNull();
    expect(state.occupancy.every((slot) => slot.kind === "bot")).toBe(true);
    expect(royaltyReducer.view?.(state, null)?.payload).toMatchObject({ phase: "waiting" });
  });

  it("a deal tick starts Game 1, opened by the 3 of clubs holder, and records its seed", () => {
    const { state, events } = dealt();

    expect(state.gameNumber).toBe(1);
    expect(state.game).toEqual(dealGame(SEED, "three-of-clubs-holder"));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: "royalty.game_started",
      durable: true,
      from: null,
      payload: { gameNumber: 1, opener: state.game!.turn, seed: SEED },
    });
  });

  it("rejects a deal while a Game is in progress", () => {
    const result = royaltyReducer.handle(dealt().state, tick({ action: "deal", seed: 9 }), ctx());

    expect(result).toEqual({ ok: false, reason: "game_in_progress" });
  });
});

describe("royaltyReducer — bot plays", () => {
  it("a legal play by the seat to move emits hand_played and passes the turn on", () => {
    const { state } = dealt();
    const seat = state.game!.turn;
    const card = lowestCard(state);

    const result = royaltyReducer.handle(
      state,
      tick({ action: "play", seat, cards: [card] }),
      ctx(),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.emit).toEqual([
      expect.objectContaining({
        kind: "royalty.hand_played",
        durable: true,
        payload: { seat, hand: { type: "single", cards: [card] } },
      }),
    ]);
    expect(result.state.game!.players[seat].hand).toHaveLength(12);
    expect(result.state.game!.turn).not.toBe(seat);
  });

  it("rejects cards that don't form a Hand", () => {
    const { state } = dealt();
    const game = state.game!;
    const hand = game.players[game.turn].hand;
    const mismatched = [hand[0]!, hand.at(-1)!];

    const result = royaltyReducer.handle(
      state,
      tick({ action: "play", seat: game.turn, cards: mismatched }),
      ctx(),
    );

    expect(result).toEqual({ ok: false, reason: "illegal_hand" });
  });

  it("rejects a play out of turn", () => {
    const { state } = dealt();
    const other = ALL_SEATS.find((seat) => seat !== state.game!.turn)!;
    const card = state.game!.players[other].hand[0]!;

    const result = royaltyReducer.handle(
      state,
      tick({ action: "play", seat: other, cards: [card] }),
      ctx(),
    );

    expect(result).toEqual({ ok: false, reason: "not_your_turn" });
  });

  it("rejects a play of cards the seat doesn't hold", () => {
    const { state } = dealt();
    const seat = state.game!.turn;
    const notHeld = state.game!.players[(seat + 1) % 4]!.hand[0]!;

    const result = royaltyReducer.handle(
      state,
      tick({ action: "play", seat, cards: [notHeld] }),
      ctx(),
    );

    expect(result).toEqual({ ok: false, reason: "illegal_move" });
  });

  it("rejects a pass on an empty Trick (the leader must play)", () => {
    const { state } = dealt();

    const result = royaltyReducer.handle(
      state,
      tick({ action: "pass", seat: state.game!.turn }),
      ctx(),
    );

    expect(result).toEqual({ ok: false, reason: "cannot_pass_lead" });
  });

  it("a pass after a play emits passed", () => {
    const { state } = dealt();
    const leader = state.game!.turn;

    const played = royaltyReducer.handle(
      state,
      tick({ action: "play", seat: leader, cards: [lowestCard(state)] }),
      ctx(),
    );

    if (!played.ok) {
      throw new Error(played.reason);
    }

    const next = played.state.game!.turn;
    const passed = royaltyReducer.handle(played.state, tick({ action: "pass", seat: next }), ctx());

    expect(passed.ok && passed.emit).toEqual([
      expect.objectContaining({ kind: "royalty.passed", payload: { seat: next } }),
    ]);
  });

  it("rejects a bot tick for a seat a human holds", () => {
    const { state } = dealt();
    const seat = state.game!.turn;
    const occupancy = state.occupancy.with(seat, { kind: "human", userId: "alice" });

    const result = royaltyReducer.handle(
      { ...state, occupancy: [occupancy[0]!, occupancy[1]!, occupancy[2]!, occupancy[3]!] },
      tick({ action: "play", seat, cards: [lowestCard(state)] }),
      ctx(),
    );

    expect(result).toEqual({ ok: false, reason: "not_a_bot_seat" });
  });

  it("rejects play before any Game is dealt", () => {
    const result = royaltyReducer.handle(fresh(), tick({ action: "pass", seat: 0 }), ctx());

    expect(result).toEqual({ ok: false, reason: "no_game_in_progress" });
  });
});

describe("royaltyReducer — Game boundaries", () => {
  it("emits game_ended with every seat's Title once the Game is decided", () => {
    const { state } = dealt();

    const { state: ended, events } = playOut(state, (evs) =>
      evs.some((e) => e.kind === "royalty.game_ended"),
    );

    const last = events.at(-1)!;
    expect(last.kind).toBe("royalty.game_ended");

    const { gameNumber, titles } = gameEndedPayload.assert(last.payload);
    expect(gameNumber).toBe(1);
    expect(Object.values(titles).toSorted((a, b) => a.localeCompare(b))).toEqual([
      "joker",
      "king",
      "queen",
      "third",
    ]);
    expect(royaltyReducer.view?.(ended, null)?.payload).toMatchObject({ phase: "between_games" });
  });

  it("the next deal opens the tribute, after which the King leads Game 2", () => {
    const { state } = dealt();

    const { state: ended, events } = playOut(state, (evs) =>
      evs.some((e) => e.kind === "royalty.game_ended"),
    );

    const { titles } = gameEndedPayload.assert(events.at(-1)!.payload);
    const king = ALL_SEATS.find((seat) => titles[seat] === "king");

    const { state: next, events: tribute } = playOut(ended, (evs) =>
      evs.some((e) => e.kind === "royalty.game_started"),
    );

    expect(tribute[0]).toMatchObject({ kind: "royalty.tribute_started" });
    expect(next.gameNumber).toBe(2);
    expect(next.game!.turn).toBe(king);
    expect(tribute.at(-1)!.payload).toMatchObject({ gameNumber: 2, opener: king });
  });
});

describe("royaltyReducer — rehydration", () => {
  it("replays durable events to rebuild an in-progress Game", () => {
    const { state, events: dealEvents } = dealt();
    const { state: midGame, events } = playOut(state, (evs) => evs.length >= 12);

    const rebuilt = royaltyReducer.rehydrate(fresh(), [...dealEvents, ...events]);

    expect(rebuilt.gameNumber).toBe(midGame.gameNumber);
    expect(rebuilt.game).toEqual(midGame.game);
  });

  it("replays past a finished Game into the following one", () => {
    const { state, events: first } = dealt();

    const { state: ended, events: played } = playOut(state, (evs) =>
      evs.some((e) => e.kind === "royalty.game_ended"),
    );

    const second = playOut(ended, (evs) => evs.some((e) => e.kind === "royalty.hand_played"));

    const rebuilt = royaltyReducer.rehydrate(fresh(), [...first, ...played, ...second.events]);

    expect(rebuilt.gameNumber).toBe(2);
    expect(rebuilt.game).toEqual(second.state.game);
  });

  it("ignores plays whose Game start was pruned from the log", () => {
    const { state, events } = playOut(dealt().state, (evs) => evs.length >= 4);

    expect(state.game).not.toBeNull();
    expect(royaltyReducer.rehydrate(fresh(), events).game).toBeNull();
  });
});

describe("royaltyReducer — redaction", () => {
  it("a Spectator's Table shows every seat's card count but no cards", () => {
    const { state } = dealt();

    const payload = royaltyReducer.view?.(state, null)?.payload;

    expect(payload).toMatchObject({
      phase: "playing",
      gameNumber: 1,
      turn: state.game!.turn,
      mySeat: null,
      myHand: null,
    });
    expect(JSON.stringify(payload)).not.toContain('"suit"');
  });

  it("a human Player's Table carries their own hand and only theirs", () => {
    const { state } = dealt();
    const occupancy = state.occupancy.with(2, { kind: "human", userId: "alice" });

    const seated: RoyaltyState = {
      ...state,
      occupancy: [occupancy[0]!, occupancy[1]!, occupancy[2]!, occupancy[3]!],
    };

    const alice = royaltyReducer.view?.(seated, "alice")?.payload;
    const bob = royaltyReducer.view?.(seated, "bob")?.payload;

    expect(alice).toMatchObject({ mySeat: 2, myHand: state.game!.players[2].hand });
    expect(bob).toMatchObject({ mySeat: null, myHand: null });
  });

  it("strips the deal seed from game_started before it leaves the server", () => {
    const { events } = dealt();

    const wire = royaltyReducer.redact?.(events[0]!);

    expect(wire?.payload).toEqual({ gameNumber: 1, opener: expect.any(Number) });
    expect(events[0]!.payload).toHaveProperty("seed", SEED);
  });
});
