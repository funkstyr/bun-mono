import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { createAgent } from "@bun-mono/core-ui/ui-agent";

import { getAction } from "./content/catalog";
import { emptySave } from "./engine/engine";
import type { Save } from "./engine/engine";
import { IdleRpgApp } from "./idle-rpg-app";
import { createSaveStore, writeSave } from "./store/save-store";
import type { SaveStore } from "./store/save-store";

const agent = createAgent();
const COPPER = getAction("mine-copper-ore");
const BRONZE = getAction("smelt-bronze-bar");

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

  await advance(10 * COPPER.intervalMs);

  expect(entry("Copper ore in inventory")?.value).toBe(10);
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

  const result = await agent.act({ steps: [{ ref: "Start Smelt bronze bar", action: "press" }] });

  expect(result.error?.message).toBeUndefined();

  await advance(5 * BRONZE.intervalMs);

  expect(entry("Bronze bar in inventory")?.value).toBe(3);
  expect(entry("Copper ore in inventory")?.value).toBe(7);
  expect(entry("Smithing level")).toBeDefined();
  expect(entry("Active Action: Smelt bronze bar")).toBeUndefined();
  expect(screen.getByRole("status").textContent).toContain("Out of tin ore");

  await advance(5 * BRONZE.intervalMs);

  expect(entry("Bronze bar in inventory")?.value).toBe(3);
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
