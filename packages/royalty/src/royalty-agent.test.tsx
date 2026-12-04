import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { createAgent } from "@projects/core-ui/ui-agent";

import { RoyaltyApp } from "./royalty-app";

const agent = createAgent();

// A seeded Math.random, so every run (and machine) deals the same hands and
// Seat: the hand decides which of HumanSeat's paths run, and so its coverage.
function seededRandom(seed: number): () => number {
  let state = seed;

  return () => {
    state = (state + 0x6d_2b_79_f5) | 0;

    let t = Math.imul(state ^ (state >>> 15), 1 | state);

    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

beforeEach(() => {
  vi.spyOn(Math, "random").mockImplementation(seededRandom(7));
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
  localStorage.clear();
});

function visibleEntries() {
  return agent.snapshot().filter((entry) => !entry.offPage && entry.component !== "more");
}

function hand() {
  const entry = visibleEntries().find(
    (candidate) => candidate.component === "listbox" && candidate.label?.startsWith("Your hand"),
  );

  if (entry === undefined) {
    throw new Error("no hand listbox in the snapshot");
  }

  return entry;
}

test("an agent reads every seat from the table", async () => {
  render(<RoyaltyApp />);

  await screen.findByRole("region", { name: "Your seat" });

  const entries = visibleEntries();

  expect(entries.filter((entry) => !entry.label).map((entry) => entry.ref)).toEqual([]);

  const opponents = entries.filter((entry) => entry.component === "meter");

  expect(opponents).toHaveLength(3);
  expect(
    opponents.every(
      (entry) => /^(North|East|South|West)\b/.test(entry.label ?? "") && entry.value === 13,
    ),
  ).toBe(true);

  expect(hand().items).toHaveLength(13);
});

test("an agent plays a legal single on its turn", { timeout: 20_000 }, async () => {
  render(<RoyaltyApp />);

  await vi.waitFor(() => expect(hand().label).toContain("Your turn"), { timeout: 15_000 });

  const { ref, items = [] } = hand();

  // Unplayable cards are disabled options. A card in a legal pair but not a legal single is
  // enabled too, so try each until "Play cards" accepts one; pass if none does.
  let played = false;

  for (const item of items) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- each attempt runs only if the last was refused
    const attempt = await agent.act({
      steps: [
        { ref, action: "setValue", args: [[item.value]] },
        { ref: "Play cards", action: "press" },
      ],
    });

    played = attempt.ok;

    if (played) {
      break;
    }
  }

  const passed = played
    ? false
    : (await agent.act({ steps: [{ ref: "Pass", action: "press" }] })).ok;

  await act(async () => {
    await Promise.resolve();
  });

  expect(played || passed).toBe(true);
  expect(hand().items).toHaveLength(played ? 12 : 13);
});

test("an agent opens the rules and reads them", async () => {
  render(<RoyaltyApp />);

  await screen.findByRole("region", { name: "Your seat" });

  const result = await agent.act({ steps: [{ ref: "Rules", action: "press" }] });

  expect(result.error?.message).toBeUndefined();

  const rules = visibleEntries().find((entry) => entry.label === "How to play Royalty");

  expect(rules?.component).toBe("dialog");
});
