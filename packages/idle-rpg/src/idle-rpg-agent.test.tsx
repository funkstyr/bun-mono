import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { createAgent } from "@bun-mono/core-ui/ui-agent";

import { getAction } from "./content/catalog";
import { IdleRpgApp } from "./idle-rpg-app";
import { createSaveStore } from "./store/save-store";

const agent = createAgent();
const COPPER = getAction("mine-copper-ore");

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

  const entries = agent.snapshot().filter((e) => !e.offPage && e.component !== "more");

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
