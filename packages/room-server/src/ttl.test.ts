import { it } from "@effect/vitest";
import { Effect, Fiber } from "effect";
import { TestClock } from "effect/testing";
import { describe, expect, vi } from "vitest";

import { SWEEP_INTERVAL_MS, TTL_MS, startTtlSweeper, sweepLoop } from "./ttl";
import type { TtlSweepTarget } from "./ttl";

function resolvingSweep() {
  return vi.fn<() => Promise<void>>(() => Promise.resolve());
}

function throwingOnError(): never {
  throw new Error("reporter broke");
}

function noopOnError() {
  return vi.fn<(cause: unknown) => void>();
}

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
});

describe("sweepLoop", () => {
  it.effect("does not sweep before the first interval elapses", () =>
    Effect.gen(function* () {
      const sweep = resolvingSweep();

      yield* Effect.forkScoped(sweepLoop(() => [{ sweepStaleMembers: sweep }], 100, noopOnError()));
      yield* TestClock.adjust(99);

      expect(sweep).toHaveBeenCalledTimes(0);
    }),
  );

  it.effect("sweeps every resident actor once per interval", () =>
    Effect.gen(function* () {
      const a = resolvingSweep();
      const b = resolvingSweep();

      const iter = () => [{ sweepStaleMembers: a }, { sweepStaleMembers: b }];

      yield* Effect.forkScoped(sweepLoop(iter, 100, noopOnError()));
      yield* TestClock.adjust(250);

      expect(a).toHaveBeenCalledTimes(2);
      expect(b).toHaveBeenCalledTimes(2);
    }),
  );

  it.effect("reports a rejected sweep and keeps sweeping the others and later ticks", () =>
    Effect.gen(function* () {
      const boom = new Error("boom");
      const good = resolvingSweep();
      const onError = noopOnError();

      const bad: TtlSweepTarget = { sweepStaleMembers: () => Promise.reject(boom) };

      yield* Effect.forkScoped(sweepLoop(() => [bad, { sweepStaleMembers: good }], 100, onError));
      yield* TestClock.adjust(100);

      expect(good).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(boom);

      yield* TestClock.adjust(100);

      expect(good).toHaveBeenCalledTimes(2);
    }),
  );

  it.effect("does not start a new tick while a sweep is still running", () =>
    Effect.gen(function* () {
      const pending = Promise.withResolvers<void>();
      const slow = vi.fn<() => Promise<void>>(() => pending.promise);

      yield* Effect.forkScoped(sweepLoop(() => [{ sweepStaleMembers: slow }], 100, noopOnError()));

      // Tick 1 starts at t=100 and is still running at t=190.
      yield* TestClock.adjust(190);

      expect(slow).toHaveBeenCalledTimes(1);

      // Finishing at t=190 schedules tick 2 for t=290; a fixed-rate timer
      // would already have fired at t=200.
      pending.resolve();
      yield* Effect.yieldNow;
      yield* TestClock.adjust(60);

      expect(slow).toHaveBeenCalledTimes(1);
    }),
  );

  it.effect("times out a hung actor sweep and keeps sweeping the others", () =>
    Effect.gen(function* () {
      const hanging = vi.fn<() => Promise<void>>(() => Promise.withResolvers<void>().promise);
      const good = resolvingSweep();
      const onError = noopOnError();

      const iter = () => [{ sweepStaleMembers: hanging }, { sweepStaleMembers: good }];

      yield* Effect.forkScoped(sweepLoop(iter, 100, onError));
      yield* TestClock.adjust(100);

      expect(good).toHaveBeenCalledTimes(1);

      // The hung sweep times out at t=200; the next tick runs at t=300.
      yield* TestClock.adjust(200);

      expect(onError).toHaveBeenCalledTimes(1);
      expect(good).toHaveBeenCalledTimes(2);
    }),
  );

  it.effect("keeps sweeping after the error reporter itself throws", () =>
    Effect.gen(function* () {
      const good = resolvingSweep();
      const errSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

      const bad: TtlSweepTarget = { sweepStaleMembers: () => Promise.reject(new Error("boom")) };

      yield* Effect.forkScoped(
        sweepLoop(() => [bad, { sweepStaleMembers: good }], 100, throwingOnError),
      );
      yield* TestClock.adjust(200);

      expect(good).toHaveBeenCalledTimes(2);
      expect(errSpy).toHaveBeenCalled();

      errSpy.mockRestore();
    }),
  );

  it.effect("stops sweeping once the loop fiber is interrupted", () =>
    Effect.gen(function* () {
      const sweep = resolvingSweep();

      const fiber = yield* Effect.forkScoped(
        sweepLoop(() => [{ sweepStaleMembers: sweep }], 100, noopOnError()),
      );

      yield* TestClock.adjust(100);

      expect(sweep).toHaveBeenCalledTimes(1);

      yield* Fiber.interrupt(fiber);
      yield* TestClock.adjust(500);

      expect(sweep).toHaveBeenCalledTimes(1);
    }),
  );
});
