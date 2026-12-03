import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PhaseDescriptor } from "./engine";
import { useTimerEngine } from "./use-timer-engine";
import type { TimerEngineCallbacks } from "./use-timer-engine";

const sequence: Array<PhaseDescriptor> = [
  { kind: "prep", durationMs: 5000 },
  { kind: "active", durationMs: 20_000, round: 1 },
  { kind: "rest", durationMs: 10_000, round: 1 },
  { kind: "active", durationMs: 20_000, round: 2 },
  { kind: "complete", durationMs: 0 },
];

const TOTAL_MS = 55_000;

function renderEngine(callbacks: TimerEngineCallbacks = {}) {
  return renderHook(() => useTimerEngine(sequence, callbacks));
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe("useTimerEngine", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_700_000_000_000);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("start, pause and resume", () => {
    it("before start it shows the first phase at full duration and doesn't tick", () => {
      const { result } = renderEngine();

      advance(10_000);

      expect(result.current.state).toEqual({
        phaseIndex: 0,
        remainingMs: 5000,
        totalRemainingMs: TOTAL_MS,
        isPaused: false,
        isComplete: false,
      });
    });

    it("start counts the first phase down", () => {
      const { result } = renderEngine();

      act(() => {
        result.current.controls.start();
      });

      advance(2000);

      expect(result.current.state.phaseIndex).toBe(0);
      expect(result.current.state.remainingMs).toBe(3000);
      expect(result.current.state.totalRemainingMs).toBe(TOTAL_MS - 2000);
    });

    it("moves to the next phase the moment the current one runs out", () => {
      const onPhaseChange = vi.fn<NonNullable<TimerEngineCallbacks["onPhaseChange"]>>();
      const { result } = renderEngine({ onPhaseChange });

      act(() => {
        result.current.controls.start();
      });

      advance(4999);
      expect(result.current.state.phaseIndex).toBe(0);

      advance(1);
      expect(result.current.state.phaseIndex).toBe(1);
      expect(result.current.state.remainingMs).toBe(20_000);
      expect(onPhaseChange).toHaveBeenCalledExactlyOnceWith(sequence[0], sequence[1]);
    });

    it("runs every phase on time through to complete, firing onComplete once", () => {
      const onPhaseChange = vi.fn<NonNullable<TimerEngineCallbacks["onPhaseChange"]>>();
      const onComplete = vi.fn<NonNullable<TimerEngineCallbacks["onComplete"]>>();
      const { result } = renderEngine({ onPhaseChange, onComplete });

      act(() => {
        result.current.controls.start();
      });

      const seen: Array<number> = [];

      for (const ms of [5000, 20_000, 10_000, 20_000]) {
        advance(ms);
        seen.push(result.current.state.phaseIndex);
      }

      expect(seen).toEqual([1, 2, 3, 4]);
      expect(result.current.state.isComplete).toBe(true);
      expect(result.current.state.totalRemainingMs).toBe(0);
      expect(onPhaseChange).toHaveBeenCalledTimes(4);
      expect(onComplete).toHaveBeenCalledOnce();

      advance(60_000);
      expect(onComplete).toHaveBeenCalledOnce();
      expect(vi.getTimerCount()).toBe(0);
    });

    it("pause freezes the phase, and resume carries on from the same remaining time", () => {
      const { result } = renderEngine();

      act(() => {
        result.current.controls.start();
      });

      advance(2000);

      act(() => {
        result.current.controls.pause();
      });

      advance(60_000);
      expect(result.current.state).toMatchObject({
        phaseIndex: 0,
        remainingMs: 3000,
        isPaused: true,
      });

      act(() => {
        result.current.controls.resume();
      });

      advance(2999);
      expect(result.current.state).toMatchObject({ phaseIndex: 0, isPaused: false });

      advance(1);
      expect(result.current.state.phaseIndex).toBe(1);
    });

    it("counts down 3, 2, 1 once each before a phase ends", () => {
      const onCountdownTick = vi.fn<NonNullable<TimerEngineCallbacks["onCountdownTick"]>>();
      const { result } = renderEngine({ onCountdownTick });

      act(() => {
        result.current.controls.start();
      });

      advance(5000);

      expect(onCountdownTick.mock.calls).toEqual([[3], [2], [1]]);
    });

    it("skip jumps to the next phase at its full duration", () => {
      const { result } = renderEngine();

      act(() => {
        result.current.controls.start();
      });

      advance(1000);

      act(() => {
        result.current.controls.skip();
      });

      expect(result.current.state).toMatchObject({ phaseIndex: 1, remainingMs: 20_000 });
    });

    it("reset while paused goes back to the first phase, still paused", () => {
      const { result } = renderEngine();

      act(() => {
        result.current.controls.start();
      });

      advance(7000);

      act(() => {
        result.current.controls.pause();
      });

      act(() => {
        result.current.controls.reset();
      });

      advance(10_000);

      expect(result.current.state).toMatchObject({
        phaseIndex: 0,
        remainingMs: 5000,
        isPaused: true,
      });
    });

    it("stop returns to the pre-start state and stops ticking", () => {
      const { result } = renderEngine();

      act(() => {
        result.current.controls.start();
      });

      advance(7000);

      act(() => {
        result.current.controls.stop();
      });

      expect(result.current.state).toMatchObject({ phaseIndex: 0, remainingMs: 5000 });
      expect(vi.getTimerCount()).toBe(0);
    });

    it("unmounting a running timer clears its interval", () => {
      const { result, unmount } = renderEngine();

      act(() => {
        result.current.controls.start();
      });

      unmount();

      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe("no drift when ticks arrive late", () => {
    it("a late tick reads the clock, not the number of ticks", () => {
      const { result } = renderEngine();

      act(() => {
        result.current.controls.start();
      });

      // The clock jumps 2s while no tick fires (a throttled background tab); the next tick is 100ms later.
      vi.setSystemTime(Date.now() + 2000);
      advance(100);

      expect(result.current.state.remainingMs).toBe(5000 - 2100);
    });

    it("one late tick catches up through every phase that ended meanwhile", () => {
      const onPhaseChange = vi.fn<NonNullable<TimerEngineCallbacks["onPhaseChange"]>>();
      const { result } = renderEngine({ onPhaseChange });

      act(() => {
        result.current.controls.start();
      });

      // 31s pass in one gap: prep (5s) and active round 1 (20s) end, 6s into rest round 1.
      vi.setSystemTime(Date.now() + 30_900);
      advance(100);

      expect(result.current.state).toMatchObject({ phaseIndex: 2, remainingMs: 4000 });
      expect(onPhaseChange.mock.calls).toEqual([
        [sequence[0], sequence[1]],
        [sequence[1], sequence[2]],
      ]);
    });
  });
});
