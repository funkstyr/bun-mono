import { expect, test } from "vitest";

import { getAction } from "../content/catalog";
import { MAX_LEVEL, xpForLevel } from "../progression/xp-curve";
import {
  completionProgress,
  effectiveIntervalMs,
  emptySave,
  nextCompletionAt,
  OFFLINE_CAP_MS,
  settle,
  startAction,
  startRefusal,
  stopAction,
} from "./engine";
import type { ActiveAction, Save } from "./engine";

const T0 = 1_000_000;
const COPPER = getAction("mine-copper-ore");
const BRONZE = getAction("smelt-bronze-bar");
const SHRIMP = getAction("catch-shrimp");
const COOK = getAction("cook-shrimp");
const OAK = getAction("chop-oak");

function holding(items: Save["items"]): Save {
  return { ...emptySave(), items };
}

function startedCopper(): ActiveAction {
  const { activeAction } = startAction(emptySave(), "mine-copper-ore", T0);

  if (activeAction === null) {
    throw new Error("expected an Active Action");
  }

  return activeAction;
}

test("a new Save has no Active Action, no Items and 0 XP", () => {
  expect(emptySave()).toEqual({
    xp: { mining: 0, smithing: 0, fishing: 0, cooking: 0, woodcutting: 0 },
    items: {},
    activeAction: null,
    stopReason: null,
    lastSettledAt: null,
  });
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
  expect(stopped.stopReason).toEqual({ kind: "stopped" });
});

test("the next Completion is due one interval after the last settle", () => {
  expect(nextCompletionAt(startedCopper(), {})).toBe(T0 + COPPER.intervalMs);
});

test("completion progress is the fraction of the interval since the last settle", () => {
  const active = startedCopper();

  expect(completionProgress(active, {}, T0 + COPPER.intervalMs / 4)).toBe(0.25);
  expect(completionProgress(active, {}, T0 + COPPER.intervalMs * 3)).toBe(1);
});

test("smelting copper and tin pays one of each and grants two bronze bars and Smithing XP", () => {
  const started = startAction(holding({ "copper-ore": 5, "tin-ore": 5 }), "smelt-bronze-bar", T0);

  const { save, completions } = settle(started, T0 + 2 * BRONZE.intervalMs);

  expect(completions).toBe(2);
  expect(save.items).toEqual({ "copper-ore": 3, "tin-ore": 3, "bronze-bar": 4 });
  expect(save.xp.smithing).toBe(2 * BRONZE.xp);
  expect(save.activeAction).not.toBeNull();
});

test("an Action ends part-way through a batch when an input runs out", () => {
  const started = startAction(holding({ "copper-ore": 10, "tin-ore": 3 }), "smelt-bronze-bar", T0);

  const { save, completions } = settle(started, T0 + 10 * BRONZE.intervalMs);

  expect(completions).toBe(3);
  expect(save.items).toEqual({ "copper-ore": 7, "tin-ore": 0, "bronze-bar": 6 });
  expect(save.activeAction).toBeNull();
  expect(save.stopReason).toEqual({ kind: "out-of", item: "tin-ore" });
});

test("an Action ends as soon as it can't pay for the next Completion", () => {
  const started = startAction(holding({ "copper-ore": 2, "tin-ore": 2 }), "smelt-bronze-bar", T0);

  const { save } = settle(started, T0 + 2 * BRONZE.intervalMs);

  expect(save.activeAction).toBeNull();
  expect(save.stopReason).toEqual({ kind: "out-of", item: "copper-ore" });
});

test("nothing restarts after an Action ends", () => {
  const started = startAction(holding({ "copper-ore": 1, "tin-ore": 1 }), "smelt-bronze-bar", T0);
  const ended = settle(started, T0 + BRONZE.intervalMs).save;

  const later = settle({ ...ended, items: { "copper-ore": 9, "tin-ore": 9 } }, T0 + 60_000);

  expect(later.completions).toBe(0);
  expect(later.save.activeAction).toBeNull();
});

test("settling in small steps ends at the same Completion as settling once", () => {
  const started = startAction(holding({ "copper-ore": 10, "tin-ore": 3 }), "smelt-bronze-bar", T0);
  let stepped = started;

  for (let t = T0; t <= T0 + 10 * BRONZE.intervalMs; t += 700) {
    stepped = settle(stepped, t).save;
  }

  expect(stepped).toEqual(settle(started, T0 + 10 * BRONZE.intervalMs).save);
});

test("starting an Action clears the last Stop Reason", () => {
  const stopped = stopAction(startAction(emptySave(), "mine-copper-ore", T0), T0 + 1);

  expect(startAction(stopped, "mine-tin-ore", T0 + 2).stopReason).toBeNull();
});

test("an Action whose inputs can't cover one Completion is refused", () => {
  const save = holding({ "copper-ore": 4 });

  expect(startRefusal(save, BRONZE)).toEqual({ kind: "inputs", item: "tin-ore" });
  expect(startAction(save, "smelt-bronze-bar", T0)).toBe(save);
});

test("an Action above the Skill's Level is refused", () => {
  const locked = { ...COPPER, levelRequirement: 3 };

  expect(startRefusal(emptySave(), locked)).toEqual({ kind: "level", level: 3 });
});

test("an Action unlocks as soon as its Level Requirement is reached", () => {
  const locked = { ...COPPER, levelRequirement: 3 };
  const save = { ...emptySave(), xp: { ...emptySave().xp, mining: xpForLevel(3) } };

  expect(startRefusal(save, locked)).toBeNull();
});

test("a refused start leaves the running Action alone", () => {
  const mining = startAction(emptySave(), "mine-copper-ore", T0);

  expect(startAction(mining, "smelt-bronze-bar", T0 + COPPER.intervalMs)).toBe(mining);
});

test("an Active Action that already can't pay ends on the next settle", () => {
  const started = startAction(holding({ "copper-ore": 1, "tin-ore": 1 }), "smelt-bronze-bar", T0);
  const broke = { ...started, items: {} };

  const { save, completions } = settle(broke, T0 + 1);

  expect(completions).toBe(0);
  expect(save.activeAction).toBeNull();
  expect(save.stopReason).toEqual({ kind: "out-of", item: "copper-ore" });
});

test("catching shrimp grants raw shrimp and Fishing XP", () => {
  const started = startAction(emptySave(), "catch-shrimp", T0);

  const { save } = settle(started, T0 + 3 * SHRIMP.intervalMs);

  expect(save.items["raw-shrimp"]).toBe(3);
  expect(save.xp.fishing).toBe(3 * SHRIMP.xp);
});

test("chopping oak grants oak logs and Woodcutting XP", () => {
  const started = startAction(emptySave(), "chop-oak", T0);

  const { save } = settle(started, T0 + 3 * OAK.intervalMs);

  expect(save.items).toEqual({ "oak-log": 3 });
  expect(save.xp.woodcutting).toBe(3 * OAK.xp);
  expect(save.xp.mining).toBe(0);
});

test("cooking turns raw shrimp into cooked shrimp and Cooking XP", () => {
  const started = startAction(holding({ "raw-shrimp": 5 }), "cook-shrimp", T0);

  const { save } = settle(started, T0 + 2 * COOK.intervalMs);

  expect(save.items).toEqual({ "raw-shrimp": 3, "cooked-shrimp": 2 });
  expect(save.xp.cooking).toBe(2 * COOK.xp);
});

test("cooking ends when the raw shrimp run out", () => {
  const started = startAction(holding({ "raw-shrimp": 2 }), "cook-shrimp", T0);

  const { save, completions } = settle(started, T0 + 10 * COOK.intervalMs);

  expect(completions).toBe(2);
  expect(save.activeAction).toBeNull();
  expect(save.stopReason).toEqual({ kind: "out-of", item: "raw-shrimp" });
});

test("smithing a bronze pickaxe consumes bronze bars and adds the Tool", () => {
  const smith = getAction("smith-bronze-pickaxe");

  const skilled = {
    ...holding({ "bronze-bar": 5 }),
    xp: { ...emptySave().xp, smithing: xpForLevel(6) },
  };

  const started = startAction(skilled, "smith-bronze-pickaxe", T0);

  const { save } = settle(started, T0 + smith.intervalMs);

  expect(save.items["bronze-pickaxe"]).toBe(1);
  expect(save.items["bronze-bar"]).toBe(5 - (smith.inputs[0]?.count ?? 0));
});

test("Tool Actions are locked until Smithing Level 6", () => {
  expect(startRefusal(holding({ "bronze-bar": 9 }), getAction("smith-bronze-pickaxe"))).toEqual({
    kind: "level",
    level: 6,
  });
});

test("a bronze pickaxe shortens every Mining interval by 10%", () => {
  const items = { "bronze-pickaxe": 1 };

  expect(effectiveIntervalMs(COPPER, items)).toBe(COPPER.intervalMs * 0.9);
  expect(effectiveIntervalMs(getAction("mine-tin-ore"), items)).toBe(COPPER.intervalMs * 0.9);
});

test("a bronze harpoon shortens every Fishing interval by 10%", () => {
  expect(effectiveIntervalMs(SHRIMP, { "bronze-harpoon": 1 })).toBe(SHRIMP.intervalMs * 0.9);
});

test("Skills without a Tool run at base speed", () => {
  const items = { "bronze-pickaxe": 1, "bronze-harpoon": 1 };

  expect(effectiveIntervalMs(BRONZE, items)).toBe(BRONZE.intervalMs);
  expect(effectiveIntervalMs(COOK, items)).toBe(COOK.intervalMs);
});

test("a Tool for another Skill doesn't change this one", () => {
  expect(effectiveIntervalMs(COPPER, { "bronze-harpoon": 1 })).toBe(COPPER.intervalMs);
});

test("Offline Progress uses the interval after the Best Tool's bonus", () => {
  const away = 27 * COPPER.intervalMs;
  const bare = startAction(emptySave(), "mine-copper-ore", T0);
  const tooled = startAction(holding({ "bronze-pickaxe": 1 }), "mine-copper-ore", T0);

  expect(settle(bare, T0 + away).completions).toBe(27);
  expect(settle(tooled, T0 + away).completions).toBe(30);
});

test("with a Tool, the next Completion is due one shortened interval after the last settle", () => {
  const items = { "bronze-pickaxe": 1 };
  const active = startedCopper();

  expect(nextCompletionAt(active, items)).toBe(T0 + COPPER.intervalMs * 0.9);
  expect(completionProgress(active, items, T0 + COPPER.intervalMs * 0.45)).toBe(0.5);
});

test("owning several pickaxes applies only the highest-Tier one", () => {
  const items = { "bronze-pickaxe": 1, "iron-pickaxe": 1, "steel-pickaxe": 1 };

  expect(effectiveIntervalMs(COPPER, items)).toBe(COPPER.intervalMs * 0.7);
});

test("the mithril harpoon shortens Fishing by 40%", () => {
  const lobster = getAction("catch-lobster");

  expect(effectiveIntervalMs(lobster, { "mithril-harpoon": 1 })).toBe(lobster.intervalMs * 0.6);
});

test("settling a Woodcutting Action with an axe credits Completions at the shortened interval", () => {
  const away = 27 * OAK.intervalMs;
  const bare = startAction(emptySave(), "chop-oak", T0);
  const axed = startAction(holding({ "bronze-axe": 1, "iron-axe": 1 }), "chop-oak", T0);

  expect(effectiveIntervalMs(OAK, { "iron-axe": 1 })).toBe(OAK.intervalMs * 0.8);
  expect(settle(bare, T0 + away).completions).toBe(27);
  expect(settle(axed, T0 + away).completions).toBe(33);
});

function miningAt(level: number): Save {
  return { ...emptySave(), xp: { ...emptySave().xp, mining: xpForLevel(level) } };
}

test("higher-Tier Actions stay locked until their Level Requirement is reached", () => {
  const iron = getAction("mine-iron-ore");
  expect(startRefusal(miningAt(14), iron)).toEqual({ kind: "level", level: 15 });
  expect(startRefusal(miningAt(15), iron)).toBeNull();
});

test("steel bars take iron ore and two coal", () => {
  const steel = getAction("smelt-steel-bar");

  const smith = {
    ...holding({ "iron-ore": 1, coal: 3 }),
    xp: { ...emptySave().xp, smithing: xpForLevel(30) },
  };

  const started = startAction(smith, "smelt-steel-bar", T0);

  const { save } = settle(started, T0 + 5 * steel.intervalMs);

  expect(save.items).toEqual({ "iron-ore": 0, coal: 1, "steel-bar": 1 });
  expect(save.stopReason).toEqual({ kind: "out-of", item: "iron-ore" });
});

test("XP keeps accumulating at the max Level", () => {
  const maxed = { ...emptySave(), xp: { ...emptySave().xp, mining: xpForLevel(MAX_LEVEL) } };
  const started = startAction(maxed, "mine-copper-ore", T0);

  const { save } = settle(started, T0 + 2 * COPPER.intervalMs);

  expect(save.xp.mining).toBe(xpForLevel(MAX_LEVEL) + 2 * COPPER.xp);
});

test("an hour away while mining credits an hour of Completions", () => {
  const started = startAction(emptySave(), "mine-copper-ore", T0);

  const { save, completions } = settle(started, T0 + 3_600_000);

  expect(completions).toBe(3_600_000 / COPPER.intervalMs);
  expect(save.items["copper-ore"]).toBe(3_600_000 / COPPER.intervalMs);
});

test("the Offline Cap is 7 days", () => {
  expect(OFFLINE_CAP_MS).toBe(7 * 24 * 60 * 60 * 1000);
});

test("an absence longer than the Offline Cap credits exactly the cap", () => {
  const started = startAction(emptySave(), "mine-copper-ore", T0);

  const { completions } = settle(started, T0 + OFFLINE_CAP_MS + 5 * 3_600_000);

  expect(completions).toBe(OFFLINE_CAP_MS / COPPER.intervalMs);
});

test("time beyond the Offline Cap isn't credited later either", () => {
  const started = startAction(emptySave(), "mine-copper-ore", T0);
  const back = T0 + OFFLINE_CAP_MS + 5 * 3_600_000;
  const capped = settle(started, back).save;

  expect(settle(capped, back).completions).toBe(0);
  expect(settle(capped, back + COPPER.intervalMs).completions).toBe(1);
});

test("elapsed time of zero or less does nothing", () => {
  const started = startAction(emptySave(), "mine-copper-ore", T0);

  expect(settle(started, T0)).toEqual({ save: started, completions: 0 });
  expect(settle(started, T0 - 60_000)).toEqual({ save: started, completions: 0 });
});

test("settling an hour of mining in small steps gives the same Save as settling once", () => {
  const started = startAction(holding({ "bronze-pickaxe": 1 }), "mine-copper-ore", T0);
  let stepped = started;

  for (let t = T0; t <= T0 + 3_600_000; t += 1234) {
    stepped = settle(stepped, t).save;
  }

  stepped = settle(stepped, T0 + 3_600_000).save;

  expect(stepped).toEqual(settle(started, T0 + 3_600_000).save);
});

test("a settle that credits Completions records when it credited them", () => {
  const started = startAction(emptySave(), "mine-copper-ore", T0);

  const { save } = settle(started, T0 + 2.5 * COPPER.intervalMs);

  expect(save.lastSettledAt).toBe(T0 + 2 * COPPER.intervalMs);
});

test("lastSettledAt is kept when an Action ends and when nothing is credited", () => {
  const started = startAction(holding({ "copper-ore": 1, "tin-ore": 1 }), "smelt-bronze-bar", T0);
  const ended = settle(started, T0 + 5 * BRONZE.intervalMs).save;

  expect(ended.lastSettledAt).toBe(T0 + BRONZE.intervalMs);
  expect(settle(ended, T0 + 99 * BRONZE.intervalMs).save.lastSettledAt).toBe(
    T0 + BRONZE.intervalMs,
  );
});
