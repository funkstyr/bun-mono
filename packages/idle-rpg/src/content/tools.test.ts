import { expect, test } from "vitest";

import { ACTIONS } from "./catalog";
import { TOOLS, bestTool } from "./tools";
import type { Tool } from "./tools";

const GATHERING = ["mining", "fishing", "woodcutting"] as const;

test("each gathering Skill's Tools form a strict Tier order", () => {
  for (const skill of GATHERING) {
    const tools = TOOLS.filter((tool) => tool.skill === skill);
    const tiers = tools.map((tool) => tool.tier);
    const bonuses = tools.map((tool) => tool.speedBonus);

    expect(tiers).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(bonuses).toEqual([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]);
    expect(tiers).toEqual(tiers.toSorted((a, b) => a - b));
    expect(new Set(tiers).size).toBe(tiers.length);
    expect(bonuses).toEqual(bonuses.toSorted((a, b) => a - b));
    expect(new Set(bonuses).size).toBe(bonuses.length);
  }
});

test("only gathering Skills have Tools", () => {
  expect(TOOLS.filter((tool) => !GATHERING.some((skill) => skill === tool.skill))).toEqual([]);
});

test("every Tool is made by a Smithing Action", () => {
  const smithed = new Set(
    ACTIONS.filter((a) => a.skill === "smithing").flatMap((a) => a.outputs.map((s) => s.item)),
  );

  expect(TOOLS.filter((tool) => !smithed.has(tool.item))).toEqual([]);
});

test("a Skill has no Best Tool until one of its Tools is held", () => {
  expect(bestTool("mining", {})).toBeNull();
  expect(bestTool("mining", { "bronze-pickaxe": 0 })).toBeNull();
  expect(bestTool("mining", { "bronze-harpoon": 1 })).toBeNull();
});

test("the Best Tool is the highest Tier held", () => {
  const bronze: Tool = { item: "bronze-pickaxe", skill: "mining", tier: 1, speedBonus: 0.1 };
  const higher: Tool = { item: "bronze-bar", skill: "mining", tier: 2, speedBonus: 0.2 };

  expect(bestTool("mining", { "bronze-pickaxe": 1, "bronze-bar": 1 }, [higher, bronze])).toBe(
    higher,
  );
  expect(bestTool("mining", { "bronze-pickaxe": 1 }, [higher, bronze])).toBe(bronze);
});

test("with several axes held, Woodcutting's Best Tool is the highest-Tier axe", () => {
  const items = { "bronze-axe": 1, "steel-axe": 2, "iron-axe": 1 };

  expect(bestTool("woodcutting", items)?.item).toBe("steel-axe");
  expect(bestTool("woodcutting", { ...items, "starmetal-axe": 1 })?.item).toBe("starmetal-axe");
});

test("an axe never speeds up Mining or Fishing, and no pickaxe or harpoon speeds up Woodcutting", () => {
  const axes = { "bronze-axe": 1, "starmetal-axe": 1 };
  const others = { "starmetal-pickaxe": 1, "starmetal-harpoon": 1 };

  expect(bestTool("mining", axes)).toBeNull();
  expect(bestTool("fishing", axes)).toBeNull();
  expect(bestTool("woodcutting", others)).toBeNull();
  expect(bestTool("mining", { ...axes, ...others })?.item).toBe("starmetal-pickaxe");
  expect(bestTool("fishing", { ...axes, ...others })?.item).toBe("starmetal-harpoon");
});
