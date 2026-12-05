import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Hand } from "../engine";
import { NO_NAMES } from "./play-motion";
import type { TableMoment } from "./play-motion";
import { PLAY_TRANSITION, usePlayMotion } from "./use-play-motion";

type Start = (options: { update: () => void; types: Array<string> }) => {
  updateCallbackDone: Promise<void>;
  ready: Promise<void>;
  finished: Promise<void>;
};

const PAIR_7: Hand = {
  type: "pair",
  cards: [
    { rank: 7, suit: "C" },
    { rank: 7, suit: "H" },
  ],
};

const LEAD: TableMoment = { inPlay: true, top: null, lastPlayer: null };
const YOUR_PAIR: TableMoment = { inPlay: true, top: PAIR_7, lastPlayer: 2 };
const EAST_PAIR: TableMoment = { inPlay: true, top: PAIR_7, lastPlayer: 1 };

const moment = (value: TableMoment): TableMoment => value;

// A fake `document.startViewTransition` that holds the update until `run()`, then finishes.
function stubTransitions() {
  const pending: Array<() => void> = [];

  const start = vi.fn<Start>(({ update }) => {
    const done = new Promise<void>((resolve) => {
      pending.push(() => {
        update();
        resolve();
      });
    });

    return { updateCallbackDone: done, ready: done, finished: done };
  });

  Object.defineProperty(document, "startViewTransition", {
    configurable: true,
    writable: true,
    value: start,
  });

  return {
    start,
    run: async () => {
      await act(async () => {
        pending.shift()?.();
        await Promise.resolve();
      });
    },
  };
}

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({ matches: false, media: query })),
  );
});

afterEach(() => {
  Reflect.deleteProperty(document, "startViewTransition");
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe("usePlayMotion", () => {
  it("shows a play at once where the browser has no View Transitions", () => {
    const { result, rerender } = renderHook(({ value }) => usePlayMotion(value, moment, 2), {
      initialProps: { value: LEAD },
    });

    rerender({ value: YOUR_PAIR });

    expect(result.current).toEqual({ shown: YOUR_PAIR, names: NO_NAMES });
  });

  it("names your played cards in the fan before the transition snapshots the Table", () => {
    const { start } = stubTransitions();

    const { result, rerender } = renderHook(({ value }) => usePlayMotion(value, moment, 2), {
      initialProps: { value: LEAD },
    });

    rerender({ value: YOUR_PAIR });

    expect(result.current.shown).toBe(LEAD);
    expect(result.current.names.fanCards).toEqual(new Set(["7C", "7H"]));
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ types: [PLAY_TRANSITION] }));
  });

  it("draws the play on the Table inside the transition, then drops the names", async () => {
    const transitions = stubTransitions();

    const { result, rerender } = renderHook(({ value }) => usePlayMotion(value, moment, 2), {
      initialProps: { value: LEAD },
    });

    rerender({ value: EAST_PAIR });

    expect(result.current.names.seatStack).toBe(1);

    await transitions.run();

    expect(result.current).toEqual({ shown: EAST_PAIR, names: NO_NAMES });
  });

  it("shows a pass at once, with nothing to move", () => {
    const { start } = stubTransitions();

    const { result, rerender } = renderHook(({ value }) => usePlayMotion(value, moment, 2), {
      initialProps: { value: EAST_PAIR },
    });

    const passed = { ...EAST_PAIR };

    rerender({ value: passed });

    expect(result.current.shown).toBe(passed);
    expect(start).not.toHaveBeenCalled();
  });

  it("animates nothing while the Log/Chat sheet covers the Table", () => {
    const { start } = stubTransitions();

    const ticker = document.createElement("div");
    const trigger = document.createElement("button");

    ticker.dataset["logTicker"] = "";
    trigger.setAttribute("aria-expanded", "true");
    ticker.append(trigger);
    document.body.append(ticker);

    const { result, rerender } = renderHook(({ value }) => usePlayMotion(value, moment, 2), {
      initialProps: { value: LEAD },
    });

    rerender({ value: YOUR_PAIR });

    expect(result.current.shown).toBe(YOUR_PAIR);
    expect(start).not.toHaveBeenCalled();
  });
});
