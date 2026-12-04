import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { createAgent } from "@projects/core-ui/ui-agent";

import type { Action } from "./content/action";
import { getAction } from "./content/catalog";
import { SKILL_NAMES } from "./content/skills";
import type { SkillId } from "./content/skills";
import { emptySave } from "./engine/engine";
import type { Save } from "./engine/engine";
import { formatXp } from "./format";
import { IdleRpgApp } from "./idle-rpg-app";
import { MAX_LEVEL, xpForLevel } from "./progression/xp-curve";
import { createSaveStore, writeSave } from "./store/save-store";
import type { SaveStore } from "./store/save-store";

const agent = createAgent();
const COPPER = getAction("mine-copper-ore");
const BRONZE = getAction("smelt-bronze-bar");
const SHRIMP = getAction("catch-shrimp");
const COOK = getAction("cook-shrimp");
const OAK = getAction("chop-oak");

// Opens the Action's Skill tab, then presses its Start. Pressing a Start in a
// closed tab makes the agent open every closed tab (and Smithing's recipe tabs)
// to search for it, which is slow enough to time out on CI. The tab gets its own
// act and a render tick first: in one act, a slow runner can press before the
// new tab has rendered, and the Start isn't on the page yet.
async function pressStart(action: Action) {
  const opened = await agent.act({
    steps: [{ ref: "Skills", action: "setValue", args: [action.skill] }],
  });

  expect(opened.error?.message).toBeUndefined();

  await advance(20);

  return agent.act({ steps: [{ ref: `Start ${action.name}`, action: "press" }] });
}

// Opens a Skill's tab and checks its Level Meter; only the open tab's Meter is visible.
async function expectLevelOne(skill: SkillId): Promise<void> {
  await agent.act({ steps: [{ ref: "Skills", action: "setValue", args: [skill] }] });

  await advance(20);

  expect(entry(`${SKILL_NAMES[skill]} level`)?.value).toBe(1);
}

function storeWith(name: string, save: Partial<Save>): SaveStore {
  const store = createSaveStore(name);

  writeSave(store, emptySave(), { ...emptySave(), ...save });

  return store;
}

function storeHolding(name: string, items: Save["items"]): SaveStore {
  const store = createSaveStore(name);

  writeSave(store, emptySave(), { ...emptySave(), items });

  return store;
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

function entry(label: string) {
  return agent.snapshot().find((e) => !e.offPage && e.label === label);
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

test("every control an agent sees has a name", async () => {
  render(<IdleRpgApp store={createSaveStore("idle-rpg-test-names")} />);

  await advance(20);

  // "more" and "closed" are the bridge's own placeholders for off-screen and
  // closed-tab controls, not controls.
  const entries = agent
    .snapshot()
    .filter((e) => !e.offPage && e.component !== "more" && e.component !== "closed");

  for (const e of entries) {
    expect(e.label, `${e.component} ${e.ref} has no name`).toBeTruthy();
  }

  const labels = entries.map((e) => e.label);

  for (const label of ["Skills", "Mining level", "Start Mine copper ore"]) {
    expect(labels, `${label} is missing`).toContain(label);
  }
});

test("an agent mines copper ore and reads its inventory and Mining level", async () => {
  render(<IdleRpgApp store={createSaveStore("idle-rpg-test-mine")} />);

  await advance(20);

  const result = await agent.act({ steps: [{ ref: "Start Mine copper ore", action: "press" }] });

  expect(result.error?.message).toBeUndefined();

  const toLevel2 = Math.ceil(xpForLevel(2) / COPPER.xp);

  await advance(toLevel2 * COPPER.intervalMs);

  expect(entry("Copper ore in inventory")?.value).toBe(toLevel2);
  expect(entry("Mining level")?.value).toBe(2);
  expect(entry("Active Action: Mine copper ore")).toBeDefined();

  const stopped = await agent.act({ steps: [{ ref: "Stop", action: "press" }] });

  expect(stopped.error?.message).toBeUndefined();

  await advance(20);

  expect(entry("Active Action: Mine copper ore")).toBeUndefined();
});

test("the Save is still there after a reload", async () => {
  const first = render(<IdleRpgApp store={createSaveStore("idle-rpg-test-reload")} />);

  await advance(20);

  await agent.act({ steps: [{ ref: "Start Mine copper ore", action: "press" }] });

  await advance(3 * COPPER.intervalMs);

  first.unmount();

  render(<IdleRpgApp store={createSaveStore("idle-rpg-test-reload")} />);

  await advance(20);

  expect(entry("Copper ore in inventory")?.value).toBe(3);
  expect(entry("Active Action: Mine copper ore")).toBeDefined();
});

test("an agent smelts bronze bars until the tin ore runs out", async () => {
  render(
    <IdleRpgApp store={storeHolding("idle-rpg-test-smelt", { "copper-ore": 10, "tin-ore": 3 })} />,
  );

  await advance(20);

  const result = await pressStart(BRONZE);

  expect(result.error?.message).toBeUndefined();

  await advance(5 * BRONZE.intervalMs);

  expect(entry("Bronze bar in inventory")?.value).toBe(6);
  expect(entry("Copper ore in inventory")?.value).toBe(7);
  expect(entry("Smithing level")).toBeDefined();
  expect(entry("Active Action: Smelt bronze bar")).toBeUndefined();
  expect(screen.getByRole("status").textContent).toContain("Out of tin ore");

  await advance(5 * BRONZE.intervalMs);

  expect(entry("Bronze bar in inventory")?.value).toBe(6);
  expect(screen.getByRole("status").textContent).toContain("Out of tin ore");
});

test("an Action the player can't pay for can't be started, and says why", async () => {
  render(<IdleRpgApp store={storeHolding("idle-rpg-test-refuse", { "copper-ore": 4 })} />);

  await advance(20);

  const opened = await agent.act({
    steps: [{ ref: "Skills", action: "setValue", args: ["smithing"] }],
  });

  expect(opened.error?.message).toBeUndefined();

  await advance(20);

  const start = screen.getByRole("button", { name: "Start Smelt bronze bar" });

  expect(start.getAttribute("aria-disabled")).toBe("true");
  expect(start.getAttribute("aria-describedby")).toBe(screen.getByText("Not enough Tin ore").id);

  start.focus();

  expect(document.activeElement).toBe(start);
  expect(entry("Active Action: Smelt bronze bar")).toBeUndefined();
});

test("the skill list shows all five Skills, each with a Level Meter", async () => {
  render(<IdleRpgApp store={createSaveStore("idle-rpg-test-skills")} />);

  await advance(20);

  const skills = agent.snapshot().find((e) => e.label === "Skills");

  expect(skills?.items?.map((item) => item.value)).toEqual([
    "mining",
    "smithing",
    "fishing",
    "cooking",
    "woodcutting",
  ]);

  await expectLevelOne("mining");

  await expectLevelOne("smithing");

  await expectLevelOne("fishing");

  await expectLevelOne("cooking");

  await expectLevelOne("woodcutting");
});

test("an agent chops oak and reads its logs and Woodcutting level", async () => {
  render(<IdleRpgApp store={createSaveStore("idle-rpg-test-chop")} />);

  await advance(20);

  const chopped = await pressStart(OAK);

  expect(chopped.error?.message).toBeUndefined();

  const toLevel2 = Math.ceil(xpForLevel(2) / OAK.xp);

  await advance(toLevel2 * OAK.intervalMs);

  expect(entry("Oak log in inventory")?.value).toBe(toLevel2);
  expect(entry("Woodcutting level")?.value).toBe(2);
  expect(entry("Active Action: Chop oak")).toBeDefined();
});

test("a locked tree's Start stays focusable and says which Level unlocks it", async () => {
  render(<IdleRpgApp store={createSaveStore("idle-rpg-test-locked-tree")} />);

  await advance(20);

  await agent.act({ steps: [{ ref: "Skills", action: "setValue", args: ["woodcutting"] }] });

  await advance(20);

  const willow = screen.getByRole("button", { name: "Start Chop willow" });
  const pressed = await agent.act({ steps: [{ ref: "Start Chop willow", action: "press" }] });

  expect(willow.getAttribute("aria-disabled")).toBe("true");
  expect(document.getElementById(willow.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
    "Locked until Level 10",
  );
  expect(pressed.error).toBeDefined();
  expect(entry("Active Action: Chop willow")).toBeUndefined();

  willow.focus();

  expect(document.activeElement).toBe(willow);
});

test("an agent catches shrimp, cooks it, and reads both counts", async () => {
  render(<IdleRpgApp store={createSaveStore("idle-rpg-test-shrimp")} />);

  await advance(20);

  const caught = await pressStart(SHRIMP);

  expect(caught.error?.message).toBeUndefined();

  await advance(4 * SHRIMP.intervalMs);

  expect(entry("Raw shrimp in inventory")?.value).toBe(4);

  const cooking = await pressStart(COOK);

  expect(cooking.error?.message).toBeUndefined();

  await advance(6 * COOK.intervalMs);

  expect(entry("Cooked shrimp in inventory")?.value).toBe(4);
  expect(entry("Raw shrimp in inventory")).toBeUndefined();
  expect(screen.getByRole("status").textContent).toContain("Out of raw shrimp");
});

test("with a bronze pickaxe, Mining cards show the shortened interval and the Tool is marked", async () => {
  render(<IdleRpgApp store={storeHolding("idle-rpg-test-tools", { "bronze-pickaxe": 1 })} />);

  await advance(20);

  const copperCard = screen
    .getByRole("button", { name: "Start Mine copper ore" })
    .closest("[data-slot=card]");

  expect(copperCard?.textContent).toContain("2.7 s");
  expect(entry("Bronze pickaxe in inventory")?.value).toBe(1);
  expect(screen.getByText("Tool")).toBeDefined();
});

test("with an iron axe, Woodcutting cards show the shortened interval", async () => {
  render(<IdleRpgApp store={storeHolding("idle-rpg-test-axe", { "iron-axe": 1 })} />);

  await advance(20);

  await agent.act({ steps: [{ ref: "Skills", action: "setValue", args: ["woodcutting"] }] });

  await advance(20);

  const oakCard = screen
    .getByRole("button", { name: "Start Chop oak" })
    .closest("[data-slot=card]");

  expect(oakCard?.textContent).toContain("2.4 s");
  expect(entry("Iron axe in inventory")?.value).toBe(1);
});

function ironStart(): HTMLElement {
  return screen.getByRole("button", { name: "Start Mine iron ore" });
}

test("a higher-Tier card is locked below its Level and unlocks on reaching it", async () => {
  const store = storeWith("idle-rpg-test-tier", {
    xp: { ...emptySave().xp, mining: xpForLevel(15) - COPPER.xp },
  });

  render(<IdleRpgApp store={store} />);

  await advance(20);

  expect(ironStart().getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByText("Locked until Level 15")).toBeDefined();

  await agent.act({ steps: [{ ref: "Start Mine copper ore", action: "press" }] });

  await advance(COPPER.intervalMs);

  expect(entry("Mining level")?.value).toBe(15);
  expect(ironStart().getAttribute("aria-disabled")).toBeNull();
});

test("at the max Level the Level Meter reads as maxed", async () => {
  const store = storeWith("idle-rpg-test-max", {
    xp: { ...emptySave().xp, mining: xpForLevel(MAX_LEVEL) + 7 },
  });

  render(<IdleRpgApp store={store} />);

  await advance(20);

  const meter = screen.getByRole("meter", { name: "Mining level" });

  expect(entry("Mining level")?.value).toBe(MAX_LEVEL);
  expect(meter.getAttribute("aria-valuetext")).toBe(
    `Level ${MAX_LEVEL} (max), ${formatXp(xpForLevel(MAX_LEVEL) + 7)} XP`,
  );
});
