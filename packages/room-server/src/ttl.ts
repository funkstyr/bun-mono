import { Cause, Data, Effect, Fiber, Schedule } from "effect";

// Disconnect TTL. A Member's slot is reclaimed when `last_seen_at`
// (which is `null` while any connection is live, set on full disconnect)
// is older than this. Mirrors the pacing-constants convention in
// `packages/royalty/src/engine.ts` — tuned in code, not at runtime.
export const TTL_MS = 24 * 60 * 60 * 1000;

export const SWEEP_INTERVAL_MS = 10 * 60 * 1000;

export type SweeperHandle = { stop: () => void };

// Structural target so this module doesn't import RoomActor (which imports
// TTL_MS — a value-then-type cycle waiting to break).
export type TtlSweepTarget = { sweepStaleMembers: () => Promise<void> };

export class SweepFailed extends Data.TaggedError("SweepFailed")<{ readonly cause: unknown }> {}

// The periodic sweep as an Effect. Each tick sweeps every currently-resident
// actor concurrently; one actor's failure is reported through `onError` and
// never stops the others or later ticks. Ticks are spaced *after* the
// previous tick completes, so a slow sweep can never overlap the next one.
// Rooms whose actors aren't in memory get swept lazily on the next attach
// (see `RoomActor.attach`), so no stale row outlives the next connection.
export function sweepLoop(
  iter: () => Iterable<TtlSweepTarget>,
  intervalMs: number,
  onError: (cause: unknown) => void,
): Effect.Effect<never> {
  // A sweep that outlives the interval is reported as hung so one stuck room
  // can't hold back the next tick for every other room.
  const sweepOne = (actor: TtlSweepTarget) =>
    Effect.tryPromise({
      try: () => actor.sweepStaleMembers(),
      catch: (cause) => new SweepFailed({ cause }),
    }).pipe(
      Effect.timeout(intervalMs),
      Effect.catchTag("SweepFailed", (e) => Effect.sync(() => onError(e.cause))),
      Effect.catchTag("TimeoutError", (e) => Effect.sync(() => onError(e))),
    );

  // Defects (a throwing `iter` or `onError`) are logged, never fatal: the
  // background loop must outlive any one bad tick.
  const tick = Effect.suspend(() =>
    Effect.forEach(iter(), sweepOne, { concurrency: "unbounded", discard: true }),
  ).pipe(
    Effect.catchCause((cause) =>
      Effect.sync(() => console.error("ttl-sweeper: tick failed", Cause.pretty(cause))),
    ),
  );

  return Effect.schedule(tick, Schedule.spaced(intervalMs)).pipe(Effect.andThen(Effect.never));
}

// Promise-world entrypoint for `apps/server`. Pass `intervalMs: 0` to
// disable in tests. Pass `onError` to route per-actor sweep failures
// somewhere other than `console.error`.
export function startTtlSweeper(
  iter: () => Iterable<TtlSweepTarget>,
  intervalMs: number = SWEEP_INTERVAL_MS,
  onError: (cause: unknown) => void = (cause) =>
    console.error("ttl-sweeper: actor sweep failed", cause),
): SweeperHandle {
  if (intervalMs <= 0) {
    return { stop: () => undefined };
  }

  const fiber = Effect.runFork(sweepLoop(iter, intervalMs, onError));

  return {
    stop: () => {
      Effect.runFork(Fiber.interrupt(fiber));
    },
  };
}
