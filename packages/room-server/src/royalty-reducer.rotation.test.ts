import { describe, expect, it } from "vitest";

import { stateSnapshotPayload } from "@projects/room-protocol/royalty";
import { enumerateLegalPlays, finalTitles, gameIsOver } from "@projects/royalty/engine";
import type { Seat } from "@projects/royalty/engine";
import type { Occupancy } from "@projects/royalty/seat-occupancy";

import { makeIdCounter, makeRoom } from "./_room-actor-test-utils";
import { royaltyReducer } from "./royalty-reducer";
import type { RoyaltyEvent, RoyaltyIntent, RoyaltyState } from "./royalty-reducer";

// Rotation: once every Seat is human, the last Game's Joker gives their Seat
// to the front of the queue at the deal, unless it's their first Game in it.

type Step = { state: RoyaltyState; events: Array<RoyaltyEvent> };

const claim: RoyaltyIntent = { kind: "royalty.claim_seat", payload: {}, intentId: "i" };
const start: RoyaltyIntent = { kind: "royalty.start", payload: {}, intentId: "i" };
const pass: RoyaltyIntent = { kind: "royalty.pass", payload: {}, intentId: "i" };

function apply(step: Step, intent: RoyaltyIntent, from: string): Step {
  const ctx = { now: () => 100, nextEventId: makeIdCounter(), fromUserId: from };
  const result = royaltyReducer.handle(step.state, intent, ctx);

  if (!result.ok) {
    throw new Error(`${intent.kind} rejected: ${result.reason}`);
  }

  return { state: result.state, events: [...step.events, ...result.emit] };
}

function deal(step: Step, seed: number): Step {
  return apply(
    step,
    { kind: "royalty.bot_tick", payload: { action: "deal", seed }, intentId: "i" },
    "system",
  );
}

// Every Player plays their lowest legal Hand, or passes, until the Game ends.
function playOut(from: Step): Step {
  let step = from;

  for (let n = 0; n < 500 && !gameIsOver(step.state.game!); n++) {
    const game = step.state.game!;
    const slot = step.state.occupancy[game.turn];

    if (slot.kind !== "human") {
      throw new Error("a bot Seat at an all-human table");
    }

    const [hand] = enumerateLegalPlays(game.players[game.turn].hand, game.trick.top);

    const move: RoyaltyIntent =
      hand === undefined
        ? pass
        : { kind: "royalty.play_hand", payload: { cards: [...hand.cards] }, intentId: "i" };

    step = apply(step, move, slot.userId);
  }

  return step;
}

function jokerSeat(step: Step): Seat {
  const titles = finalTitles(step.state.game!)!;

  return ([0, 1, 2, 3] as const).find((seat) => titles[seat] === "joker")!;
}

function userAt(step: Step, seat: Seat): string {
  const slot = step.state.occupancy[seat];

  return slot.kind === "human" ? slot.userId : "bot";
}

function tableFor(state: RoyaltyState, viewer: string | null) {
  return stateSnapshotPayload.assert(royaltyReducer.view?.(state, viewer)?.payload);
}

// a–d sit in the lobby, e queues behind them, and Game 1 is dealt.
function fivePlayers(): Step {
  let step: Step = {
    state: royaltyReducer.initialState({ ...makeRoom(), kind: "royalty" }),
    events: [],
  };

  for (const id of ["a", "b", "c", "d", "e"]) {
    step = apply(step, claim, id);
  }

  return deal(apply(step, start, "a"), 11);
}

describe("royaltyReducer — Rotation", () => {
  it("Game 1's Joker keeps their Seat: the openers are protected through it", () => {
    const afterOne = playOut(fivePlayers());
    const dealt = deal({ state: afterOne.state, events: [] }, 12);

    expect(dealt.events.map((e) => e.kind)).toEqual(["royalty.game_started"]);
    expect(dealt.state.queue).toEqual(["e"]);
  });

  it("after Game 2, its Joker goes to the back of the queue and the front sits down", () => {
    const afterTwo = playOut(deal(playOut(fivePlayers()), 12));
    const joker = jokerSeat(afterTwo);
    const out = userAt(afterTwo, joker);

    const dealt = deal({ state: afterTwo.state, events: [] }, 13);

    expect(dealt.events.map((e) => e.kind)).toEqual([
      "royalty.seat_changed",
      "royalty.game_started",
    ]);
    expect(dealt.events[0]?.payload).toMatchObject({
      queue: [out],
      rotation: { seat: joker, out, in: "e" },
    });
    expect(dealt.state.occupancy[joker]).toEqual({ kind: "human", userId: "e", seatedAtGame: 3 });
  });

  it("each viewer's Table says whether they rotated in, out, or watched it", () => {
    const afterTwo = playOut(deal(playOut(fivePlayers()), 12));
    const joker = jokerSeat(afterTwo);
    const out = userAt(afterTwo, joker);
    const other = ["a", "b", "c", "d"].find((id) => id !== out)!;

    const { state } = deal(afterTwo, 13);

    expect(tableFor(state, "e").rotation).toEqual({ seat: joker, viewer: "in" });
    expect(tableFor(state, out)).toMatchObject({
      rotation: { seat: joker, viewer: "out" },
      queuePosition: 1,
    });
    expect(tableFor(state, other).rotation).toEqual({ seat: joker, viewer: "other" });
    expect(tableFor(state, null).rotation).toEqual({ seat: joker, viewer: "other" });
  });

  it("the Table marks a Seat protected during its Player's first Game", () => {
    const gameOne = fivePlayers();

    expect(tableFor(gameOne.state, null).seats.map((s) => s.protectedGames)).toEqual([1, 1, 1, 1]);

    const afterTwo = playOut(deal(playOut(gameOne), 12));
    const joker = jokerSeat(afterTwo);
    const { state } = deal(afterTwo, 13);
    const protectedSeats = tableFor(state, null).seats.filter((s) => s.protectedGames === 1);

    expect(protectedSeats.map((s) => s.seat)).toEqual([joker]);
  });

  it("a Joker in their first Game in the Seat keeps it, and nobody else leaves", () => {
    const gameThree = deal(playOut(deal(playOut(fivePlayers()), 12)), 13);
    const afterThree = playOut(gameThree);
    const joker = jokerSeat(afterThree);

    // Whoever finished Joker in Game 3, make it as if they only sat down for it.
    const newcomer = { kind: "human", userId: userAt(afterThree, joker), seatedAtGame: 3 } as const;
    const seatOf = (seat: Seat) => (seat === joker ? newcomer : afterThree.state.occupancy[seat]);
    const occupancy: Occupancy = [seatOf(0), seatOf(1), seatOf(2), seatOf(3)];

    const state = { ...afterThree.state, occupancy };
    const dealt = deal({ state, events: [] }, 14);

    expect(dealt.events.map((e) => e.kind)).toEqual(["royalty.game_started"]);
    expect(dealt.state.occupancy).toEqual(state.occupancy);
    expect(tableFor(dealt.state, null).rotation).toBeNull();
  });

  it("rehydrating from the durable log reproduces the seating and the Rotation", () => {
    const gameThree = deal(playOut(deal(playOut(fivePlayers()), 12)), 13);

    const rebuilt = royaltyReducer.rehydrate(
      royaltyReducer.initialState({ ...makeRoom(), kind: "royalty" }),
      gameThree.events,
    );

    expect(rebuilt).toEqual(gameThree.state);
    expect(tableFor(rebuilt, "e").rotation).toEqual(tableFor(gameThree.state, "e").rotation);
  });
});
