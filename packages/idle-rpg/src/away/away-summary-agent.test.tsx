import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { createAgent } from "@projects/core-ui/ui-agent";

import type { Action } from "../content/action";
import { getAction } from "../content/catalog";
import { emptySave } from "../engine/engine";
import type { Save } from "../engine/engine";
import { formatXp } from "../format";
import { IdleRpgApp } from "../idle-rpg-app";
import { createSaveStore, writeSave } from "../store/save-store";

const agent = createAgent();
const COPPER = getAction("mine-copper-ore");
const HOUR = 3_600_000;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function seed(name: string, items: Save["items"]): void {
  writeSave(createSaveStore(name), emptySave(), { ...emptySave(), items });
}

// Starts an Action, closes the tab, lets `awayMs` pass, and opens the game again.
// Opens the Action's Skill tab first: pressing a Start in a closed tab makes the
// agent search every closed tab for it, which is slow enough to time out on CI.
// The tab gets its own act and a render tick, so the Start is on the page before
// the press (in one act, a slow runner can press before the tab renders).
async function closeAndReopen(name: string, start: Action, awayMs: number) {
  const first = render(<IdleRpgApp store={createSaveStore(name)} />);

  await advance(20);

  const opened = await agent.act({
    steps: [{ ref: "Skills", action: "setValue", args: [start.skill] }],
  });

  expect(opened.error?.message).toBeUndefined();

  await advance(20);

  const started = await agent.act({ steps: [{ ref: `Start ${start.name}`, action: "press" }] });

  expect(started.error?.message).toBeUndefined();

  first.unmount();

  vi.setSystemTime(Date.now() + awayMs);

  render(<IdleRpgApp store={createSaveStore(name)} />);

  await advance(20);
}

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });

  document.dispatchEvent(new Event("visibilitychange"));
}

test("an hour away while mining credits an hour and shows the Away Summary", async () => {
  await closeAndReopen("idle-rpg-away-hour", COPPER, HOUR);

  const dialog = screen.getByRole("dialog", { name: "Away Summary" });
  const mined = HOUR / COPPER.intervalMs;

  expect(dialog.textContent).toContain(`+${mined} Copper ore`);
  expect(dialog.textContent).toContain(`+${formatXp(mined * COPPER.xp)} Mining XP`);
  expect(agent.snapshot().some((e) => e.component === "dialog")).toBe(true);
});

test("a gap shorter than 60 seconds is credited without a dialog", async () => {
  await closeAndReopen("idle-rpg-away-short", COPPER, 30_000);

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(agent.snapshot().find((e) => e.label === "Copper ore in inventory")?.value).toBe(
    30_000 / COPPER.intervalMs,
  );
});

test("offline smelting stops at the right Completion and the summary says why", async () => {
  seed("idle-rpg-away-smelt", { "copper-ore": 10, "tin-ore": 3 });

  await closeAndReopen("idle-rpg-away-smelt", getAction("smelt-bronze-bar"), HOUR);

  const dialog = screen.getByRole("dialog", { name: "Away Summary" });

  expect(dialog.textContent).toContain("+6 Bronze bar");
  expect(dialog.textContent).toContain("−3 Tin ore");
  expect(dialog.textContent).toContain("Out of tin ore");
});

test("coming back to a hidden tab after a minute shows the Away Summary", async () => {
  render(<IdleRpgApp store={createSaveStore("idle-rpg-away-hidden")} />);

  await advance(20);

  await agent.act({ steps: [{ ref: "Start Mine copper ore", action: "press" }] });

  setVisibility("hidden");

  await advance(2 * 60_000);

  setVisibility("visible");

  await advance(20);

  expect(screen.getByRole("dialog", { name: "Away Summary" }).textContent).toContain(
    `+${(2 * 60_000) / COPPER.intervalMs} Copper ore`,
  );
});

test("the Away Summary closes from the keyboard", async () => {
  await closeAndReopen("idle-rpg-away-close", COPPER, HOUR);

  const close = screen.getByRole("button", { name: "Continue" });

  close.focus();

  expect(document.activeElement).toBe(close);

  const result = await agent.act({ steps: [{ ref: "Continue", action: "press" }] });

  expect(result.error?.message).toBeUndefined();

  await advance(500);

  expect(screen.queryByRole("dialog")).toBeNull();
});
