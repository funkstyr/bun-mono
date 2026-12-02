import { expect, test } from "vitest";

import { getAction } from "../content/catalog";
import {
  completionProgress,
  emptySave,
  nextCompletionAt,
  settle,
  startAction,
  stopAction,
} from "./engine";
import type { ActiveAction } from "./engine";

const T0 = 1_000_000;
const COPPER = getAction("mine-copper-ore");

function startedCopper(): ActiveAction {
  const { activeAction } = startAction(emptySave(), "mine-copper-ore", T0);

  if (activeAction === null) {
    throw new Error("expected an Active Action");
  }

  return activeAction;
}

test("a new Save has no Active Action, no Items and 0 XP", () => {
  expect(emptySave()).toEqual({ xp: { mining: 0 }, items: {}, activeAction: null });
});

test("starting an Action makes it the Active Action from now", () => {
  const save = startAction(emptySave(), "mine-copper-ore", T0);

  expect(save.activeAction).toEqual({
    actionId: "mine-copper-ore",
    startedAt: T0,
    lastSettledAt: T0,
  });
});

test("settling exactly n intervals credits n Completions", () => {
  const started = startAction(emptySave(), "mine-copper-ore", T0);

  const { save, completions } = settle(started, T0 + 4 * COPPER.intervalMs);

  expect(completions).toBe(4);
  expect(save.items["copper-ore"]).toBe(4);
  expect(save.xp.mining).toBe(4 * COPPER.xp);
});

test("a partly finished Completion keeps its progress for the next settle", () => {
  const started = startAction(emptySave(), "mine-copper-ore", T0);

  const first = settle(started, T0 + 1.5 * COPPER.intervalMs);
  const second = settle(first.save, T0 + 2 * COPPER.intervalMs);

  expect(first.completions).toBe(1);
  expect(second.completions).toBe(1);
  expect(second.save.items["copper-ore"]).toBe(2);
});

test("settling before a Completion is due changes nothing", () => {
  const started = startAction(emptySave(), "mine-copper-ore", T0);

  const result = settle(started, T0 + COPPER.intervalMs - 1);

  expect(result).toEqual({ save: started, completions: 0 });
});

test("settling with no Active Action changes nothing", () => {
  const save = emptySave();

  expect(settle(save, T0)).toEqual({ save, completions: 0 });
});

test("restarting the Active Action keeps its progress", () => {
  const started = startAction(emptySave(), "mine-copper-ore", T0);

  expect(startAction(started, "mine-copper-ore", T0 + 1000)).toBe(started);
});

test("stopping credits finished Completions, then clears the Active Action", () => {
  const started = startAction(emptySave(), "mine-copper-ore", T0);

  const stopped = stopAction(started, T0 + 2.5 * COPPER.intervalMs);

  expect(stopped.activeAction).toBeNull();
  expect(stopped.items["copper-ore"]).toBe(2);
});

test("the next Completion is due one interval after the last settle", () => {
  expect(nextCompletionAt(startedCopper())).toBe(T0 + COPPER.intervalMs);
});

test("completion progress is the fraction of the interval since the last settle", () => {
  const active = startedCopper();

  expect(completionProgress(active, T0 + COPPER.intervalMs / 4)).toBe(0.25);
  expect(completionProgress(active, T0 + COPPER.intervalMs * 3)).toBe(1);
});
