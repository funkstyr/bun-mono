import type { RoomSignal, ReducerResult } from "@projects/room-protocol/room-kind";

import { decide } from "../bot";
import { gameIsOver } from "../engine";
import { currentRoleAndTribute, effectiveAskerHand } from "../tribute/tribute-bundle";
import type { TributeBundle } from "../tribute/tribute-bundle";
import { royaltyBotDriver } from "./bot-driver";
import { royaltyReducer } from "./reducer";
import type { RoyaltyEvent, RoyaltyIntent, RoyaltyState } from "./reducer";

const STEP_MS = 1000;

const ROOM = {
  id: "room-1",
  slug: "slug-1",
  kind: "royalty",
  name: null,
  createdBy: "alice",
  createdAt: 0,
} as const;

// An intent as a test writes it; the table numbers it.
type Unnumbered = RoyaltyIntent extends infer I
  ? I extends RoyaltyIntent
    ? Omit<I, "intentId">
    : never
  : never;

// A Royalty Room driven by hand: a clock that moves `STEP_MS` per intent,
// every emitted event and signal collected, and humans played by the easy bot.
export class RoyaltyTable {
  state: RoyaltyState;
  now = 0;
  readonly events: Array<RoyaltyEvent> = [];
  readonly signals: Array<RoomSignal> = [];
  private ids = 0;

  constructor(state?: RoyaltyState) {
    this.state = state ?? royaltyReducer.initialState(ROOM);
  }

  send(unnumbered: Unnumbered, from = "system"): ReducerResult<RoyaltyState, RoyaltyEvent> {
    this.now += STEP_MS;

    const now = this.now;
    const intent: RoyaltyIntent = { ...unnumbered, intentId: this.nextId() };

    const result = royaltyReducer.handle(this.state, intent, {
      now: () => now,
      nextEventId: () => this.nextId(),
      fromUserId: from,
    });

    if (result.ok) {
      this.state = result.state;
      this.events.push(...result.emit);
      this.signals.push(...(result.signals ?? []));
    }

    return result;
  }

  claim(userId: string): void {
    this.mustSend({ kind: "royalty.claim_seat", payload: {} }, userId);
  }

  release(userId: string): void {
    this.mustSend({ kind: "royalty.release_seat", payload: {} }, userId);
  }

  deal(seed: number): void {
    this.mustSend({ kind: "royalty.bot_tick", payload: { action: "deal", seed } });
  }

  // One move by whoever's turn it is: the driver for bots, the easy strategy
  // submitted as the seated Player for humans.
  step(): void {
    const game = this.state.game;

    if (this.state.tribute !== null) {
      this.tributeStep(this.state.tribute.bundle);

      return;
    }

    if (game === null || gameIsOver(game)) {
      throw new Error("no game in progress");
    }

    const slot = this.state.occupancy[game.turn];

    if (slot.kind === "bot") {
      this.driverStep();

      return;
    }

    const move = decide({ phase: "play", strategy: "easy", state: game, seat: game.turn });

    if (move.kind === "play") {
      this.mustSend(
        { kind: "royalty.play_hand", payload: { cards: [...move.hand.cards] } },
        slot.userId,
      );
    } else {
      this.mustSend({ kind: "royalty.pass", payload: {} }, slot.userId);
    }
  }

  // One tribute ask or return: the driver for bots, the easy strategy for humans.
  private tributeStep(bundle: TributeBundle): void {
    const active = currentRoleAndTribute(bundle);

    if (active === null) {
      throw new Error("no tribute in progress");
    }

    const current = active.tribute;
    const slot = this.state.occupancy[current.asker];

    if (slot.kind === "bot") {
      this.driverStep();

      return;
    }

    const hand = effectiveAskerHand(bundle.fresh, current);

    const move =
      current.phase === "ask"
        ? decide({ phase: "tribute-ask", strategy: "easy", state: current, askerHand: hand })
        : decide({ phase: "tribute-return", strategy: "easy", state: current, giverHand: hand });

    if (move.kind === "ask") {
      this.mustSend({ kind: "royalty.tribute_ask", payload: { card: move.card } }, slot.userId);
    } else if (move.kind === "return") {
      this.mustSend(
        { kind: "royalty.tribute_return", payload: { cards: [...move.cards] } },
        slot.userId,
      );
    }
  }

  private driverStep(): void {
    const next = royaltyBotDriver.next(this.state, { random: () => 0.5, nextIntentId: () => "d" });

    if (next === null) {
      throw new Error("driver stalled");
    }

    this.mustSend(next.intent);
  }

  stepUntil(stop: (table: RoyaltyTable) => boolean): void {
    for (let n = 0; n < 1000 && !stop(this); n++) {
      this.step();
    }
  }

  playOut(): void {
    this.stepUntil(
      (table) =>
        table.state.tribute === null && table.state.game !== null && gameIsOver(table.state.game),
    );
  }

  // Deals the next Game: straight away for the first, through the tribute
  // (played out) after that.
  dealAndTribute(seed: number): void {
    this.deal(seed);
    this.stepUntil((table) => table.state.tribute === null);
  }

  // The durable events so far, as `rehydrate` would read them from the log.
  durableEvents(): Array<RoyaltyEvent> {
    return this.events.filter((event) => event.durable);
  }

  private mustSend(unnumbered: Unnumbered, from = "system"): void {
    const result = this.send(unnumbered, from);

    if (!result.ok) {
      throw new Error(`${unnumbered.kind} rejected: ${result.reason}`);
    }
  }

  private nextId(): string {
    this.ids += 1;

    return `id-${this.ids}`;
  }
}
