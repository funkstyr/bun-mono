import { expect, test } from "vitest";

import { getAction } from "../content/catalog";
import { awaySummary } from "./away-summary";
import { emptySave, settle, startAction } from "./engine";
import type { Save } from "./engine";

const T0 = 1_000_000;
const BRONZE = getAction("smelt-bronze-bar");

function holding(items: Save["items"]): Save {
  return { ...emptySave(), items };
}

test("an absence that changed nothing has an empty summary", () => {
  const save = startAction(emptySave(), "mine-copper-ore", T0);

  expect(awaySummary(save, save)).toBeNull();
});

test("the summary lists Items gained and spent and XP per Skill", () => {
  const before = startAction(holding({ "copper-ore": 5, "tin-ore": 5 }), "smelt-bronze-bar", T0);
  const after = settle(before, T0 + 2 * BRONZE.intervalMs).save;

  expect(awaySummary(before, after)).toEqual({
    gained: [{ item: "bronze-bar", count: 2 }],
    spent: [
      { item: "copper-ore", count: 2 },
      { item: "tin-ore", count: 2 },
    ],
    xp: [{ skill: "smithing", xp: 2 * BRONZE.xp }],
    stopReason: null,
  });
});

test("the summary carries the Stop Reason when the Action ended while away", () => {
  const before = startAction(holding({ "copper-ore": 10, "tin-ore": 3 }), "smelt-bronze-bar", T0);
  const after = settle(before, T0 + 3_600_000).save;

  expect(awaySummary(before, after)?.stopReason).toEqual({ kind: "out-of", item: "tin-ore" });
  expect(awaySummary(before, after)?.gained).toEqual([{ item: "bronze-bar", count: 3 }]);
});
