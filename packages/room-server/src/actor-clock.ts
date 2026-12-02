import { Duration, Effect } from "effect";
import type { Clock } from "effect";

// Bridges the actor's injected `now: () => number` into Effect's `Clock`, so
// time-aware Effect code inside the actor (e.g. `Cache` TTLs) reads the same
// clock the actor tests drive. `sleep` isn't used by actor code; it still
// waits in real time so the bridge is a lawful `Clock`.
export function clockFromNow(now: () => number): Clock.Clock {
  const nanos = (): bigint => BigInt(now()) * 1_000_000n;

  return {
    currentTimeMillisUnsafe: now,
    currentTimeMillis: Effect.sync(now),
    currentTimeNanosUnsafe: nanos,
    currentTimeNanos: Effect.sync(nanos),
    monotonicTimeNanosUnsafe: nanos,
    monotonicTimeNanos: Effect.sync(nanos),
    sleep: (duration) =>
      Effect.promise(
        () =>
          new Promise<void>((resolve) => {
            setTimeout(resolve, Duration.toMillis(duration));
          }),
      ),
  };
}
