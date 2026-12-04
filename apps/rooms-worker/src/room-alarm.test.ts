import { describe, expect, it } from "vitest";

import { RoomAlarm } from "./room-alarm";
import type { AlarmStorage, StoredTimers } from "./room-alarm";

// The object's alarm as Cloudflare keeps it, recording every write.
function storage(): AlarmStorage & { calls: Array<number | null> } {
  const calls: Array<number | null> = [];

  return {
    calls,
    setAlarm: async (at) => {
      calls.push(Number(at));
    },
    deleteAlarm: async () => {
      calls.push(null);
    },
  };
}

const NONE: StoredTimers = { refreshAt: null, vacates: [] };

describe("RoomAlarm", () => {
  it("sets the alarm for the driver's next tick", async () => {
    const store = storage();
    const timers = new RoomAlarm(store);

    timers.setDriver(500);
    await timers.arm(NONE);

    expect(store.calls).toEqual([500]);
  });

  it("writes nothing when the alarm's time hasn't changed", async () => {
    const store = storage();
    const timers = new RoomAlarm(store);

    await timers.arm({ refreshAt: 60_000, vacates: [] });
    await timers.arm({ refreshAt: 60_000, vacates: [] });

    expect(store.calls).toEqual([60_000]);
    expect(timers.alarmWrites()).toBe(1);
  });

  it("arms for whichever timer comes first, and clears once none is pending", async () => {
    const store = storage();
    const timers = new RoomAlarm(store);

    timers.setDriver(900);
    await timers.arm({ refreshAt: 60_000, vacates: [{ userId: "g-1", at: 400 }] });

    timers.setDriver(null);
    await timers.arm(NONE);

    expect(store.calls).toEqual([400, null]);
  });

  it("sets the alarm again after it fires, even for the same time", async () => {
    const store = storage();
    const timers = new RoomAlarm(store);

    await timers.arm({ refreshAt: 60_000, vacates: [] });
    timers.fired();
    await timers.arm({ refreshAt: 60_000, vacates: [] });

    expect(store.calls).toEqual([60_000, 60_000]);
  });

  it("after a wake, ticks the driver on the next alarm and arms once", async () => {
    const store = storage();
    const timers = new RoomAlarm(store);

    expect(timers.driverIdle()).toBe(true);
    expect(timers.driverDue(0)).toBe(true);

    await timers.arm(NONE);

    expect(store.calls).toEqual([null]);
  });

  it("is due only once a known tick's time has come", () => {
    const timers = new RoomAlarm(storage());

    timers.setDriver(1000);

    expect(timers.driverIdle()).toBe(false);
    expect(timers.driverDue(999)).toBe(false);
    expect(timers.driverDue(1000)).toBe(true);
  });
});
