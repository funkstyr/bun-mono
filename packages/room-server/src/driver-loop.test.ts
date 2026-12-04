import { describe, expect, it } from "vitest";

import type { RoomDriver } from "@projects/room-protocol/room-kind";

import { makeManualScheduler } from "./_room-actor-test-utils";
import { DriverLoop } from "./driver-loop";

const everySecond: RoomDriver<number, string> = {
  next: (state) => ({ delayMs: 1000, intent: `tick-${state}` }),
};

function makeLoop(dispatch: (intent: string) => Promise<boolean>) {
  const scheduler = makeManualScheduler();

  const loop = new DriverLoop({
    driver: everySecond,
    schedule: scheduler.schedule,
    random: () => 0,
    nextIntentId: () => "id",
    dispatch,
  });

  return { loop, scheduler };
}

describe("DriverLoop", () => {
  it("keeps one tick pending however often it is asked to run", () => {
    const { loop, scheduler } = makeLoop(async () => true);

    loop.ensureRunning(0);
    loop.ensureRunning(0);

    expect(scheduler.pendingDelays()).toEqual([1000]);
  });

  it("parks after a rejected tick, and the next connect wakes it", async () => {
    const { loop, scheduler } = makeLoop(async () => false);
    loop.ensureRunning(0);

    await scheduler.runNext();

    expect(scheduler.pendingDelays()).toEqual([]);

    loop.ensureRunning(0);

    expect(scheduler.pendingDelays()).toEqual([1000]);
  });

  it("recovers from a tick that throws, rather than staying busy forever", async () => {
    const { loop, scheduler } = makeLoop(async () => {
      throw new Error("db down");
    });

    loop.ensureRunning(0);

    await expect(scheduler.runNext()).rejects.toThrow("db down");

    loop.ensureRunning(0);

    expect(scheduler.pendingDelays()).toEqual([1000]);
  });
});
