import { describe, expect, it, vi } from "vitest";

import { SWEEP_INTERVAL_MS, TTL_MS, startTtlSweeper } from "./ttl";
import type { TtlSweepTarget } from "./ttl";

describe("TTL constants", () => {
  it("TTL_MS is 24 hours", () => {
    expect(TTL_MS).toBe(24 * 60 * 60 * 1000);
  });

  it("SWEEP_INTERVAL_MS is 10 minutes", () => {
    expect(SWEEP_INTERVAL_MS).toBe(10 * 60 * 1000);
  });
});

describe("startTtlSweeper", () => {
  it("does nothing and returns a no-op handle when interval is 0", () => {
    const iter = vi.fn<() => Array<TtlSweepTarget>>(() => []);
    const handle = startTtlSweeper(iter, 0);
    handle.stop();
    expect(iter).not.toHaveBeenCalled();
  });

  it("calls sweepStaleMembers on each actor each tick", () => {
    vi.useFakeTimers();

    try {
      const sweep = vi.fn<() => Promise<void>>(() => Promise.resolve());
      const fakeActor: TtlSweepTarget = { sweepStaleMembers: sweep };
      const handle = startTtlSweeper(() => [fakeActor], 100);

      vi.advanceTimersByTime(250);
      expect(sweep).toHaveBeenCalledTimes(2);

      handle.stop();
      vi.advanceTimersByTime(500);
      expect(sweep).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("logs and continues when one actor's sweep rejects", async () => {
    vi.useFakeTimers();
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      const bad: TtlSweepTarget = {
        sweepStaleMembers: () => Promise.reject(new Error("boom")),
      };

      const goodSweep = vi.fn<() => Promise<void>>(() => Promise.resolve());
      const good: TtlSweepTarget = { sweepStaleMembers: goodSweep };
      const handle = startTtlSweeper(() => [bad, good], 100);

      vi.advanceTimersByTime(100);
      await Promise.resolve();
      await Promise.resolve();

      expect(goodSweep).toHaveBeenCalledTimes(1);
      expect(errSpy).toHaveBeenCalled();

      handle.stop();
    } finally {
      errSpy.mockRestore();
      vi.useRealTimers();
    }
  });
});
