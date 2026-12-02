import { expect, test } from "vitest";

import { actionsForSkill } from "../content/catalog";
import { groupActions } from "./action-groups";

test("Smithing is grouped into Bars, then one group per metal", () => {
  const groups = groupActions(actionsForSkill("smithing"));

  expect(groups.map(({ group }) => group.name)).toEqual([
    "Bars",
    "Bronze",
    "Iron",
    "Steel",
    "Mithril",
    "Adamant",
    "Orichalcum",
    "Starmetal",
  ]);
});

test("every bronze item is in the Bronze group, every bar in Bars", () => {
  const groups = groupActions(actionsForSkill("smithing"));

  const named = (name: string): ReadonlyArray<string> =>
    groups.find(({ group }) => group.name === name)?.actions.map((action) => action.id) ?? [];

  expect(named("Bronze")).toEqual([
    "smith-bronze-axe",
    "smith-bronze-helmet",
    "smith-bronze-pickaxe",
    "smith-bronze-harpoon",
    "smith-bronze-sword",
    "smith-bronze-shield",
    "smith-bronze-legs",
    "smith-bronze-chestplate",
  ]);
  expect(named("Bars").every((id) => id.startsWith("smelt-"))).toBe(true);
  expect(named("Bars")).toHaveLength(9);
});

test("ungrouped Skills have no groups", () => {
  expect(groupActions(actionsForSkill("mining"))).toEqual([]);
});
