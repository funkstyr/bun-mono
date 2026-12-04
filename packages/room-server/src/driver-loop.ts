import type { RoomDriver } from "@projects/room-protocol/room-kind";

// Runs `run` after `delayMs`; returns a cancel. The default is setTimeout;
// tests inject a manual scheduler and fire ticks themselves.
export type ScheduleFn = (run: () => Promise<void>, delayMs: number) => () => void;

export const scheduleWithTimeout: ScheduleFn = (run, delayMs) => {
  const timer = setTimeout(() => {
    void runLogged(run);
  }, delayMs);

  return () => clearTimeout(timer);
};

// A timer callback has no caller to reject to, so a failed tick is logged.
async function runLogged(run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (error) {
    console.error("room driver tick failed:", error);
  }
}

export type DriverLoopDeps<TState, TIntent> = {
  driver: RoomDriver<TState, TIntent>;
  schedule: ScheduleFn;
  random: () => number;
  nextIntentId: () => string;
  // Applies a synthetic intent; true when the reducer accepted it.
  dispatch: (intent: TIntent) => Promise<boolean>;
};

// Keeps at most one driver tick pending for a Room. The actor calls
// `reschedule` after every state change, `ensureRunning` when someone
// connects, and `stop` when the last connection leaves, so an unwatched
// Room costs nothing.
export class DriverLoop<TState, TIntent> {
  private readonly deps: DriverLoopDeps<TState, TIntent>;
  // Non-null while a tick is scheduled or running.
  private cancel: (() => void) | null = null;

  constructor(deps: DriverLoopDeps<TState, TIntent>) {
    this.deps = deps;
  }

  ensureRunning(state: TState): void {
    if (this.cancel === null) {
      this.reschedule(state);
    }
  }

  reschedule(state: TState): void {
    this.stop();

    const tick = this.deps.driver.next(state, {
      random: this.deps.random,
      nextIntentId: this.deps.nextIntentId,
    });

    if (tick === null) {
      return;
    }

    this.cancel = this.deps.schedule(() => this.fire(tick.intent), tick.delayMs);
  }

  stop(): void {
    this.cancel?.();
    this.cancel = null;
  }

  private async fire(intent: TIntent): Promise<void> {
    // Marks the loop busy so a connect mid-tick doesn't schedule a second one.
    this.cancel = noop;

    let accepted = false;

    // An accepted tick rescheduled itself through the state change. A
    // rejected or failed one would only be chosen again, so the loop parks
    // (idle, not busy) until the next state change or connect.
    try {
      accepted = await this.deps.dispatch(intent);
    } finally {
      if (!accepted && this.cancel === noop) {
        this.cancel = null;
      }
    }

    if (!accepted) {
      console.error("room driver tick rejected; driver paused until the next state change");
    }
  }
}

function noop(): void {}
