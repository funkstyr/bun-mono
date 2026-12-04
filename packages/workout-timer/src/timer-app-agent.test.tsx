import { useState } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { createAgent } from "@projects/core-ui/ui-agent";

import { defaultSetConfig } from "./schemas";
import { readLibrary } from "./storage";
import { TimerApp } from "./timer-app";
import type { TimerKind, TimerView } from "./timer-app";
import { createSet } from "./timer-store";

const agent = createAgent();

afterEach(cleanup);

type Route = { view: TimerView; kind: TimerKind; id: string | null };

function Harness({ kind }: { kind: TimerKind }) {
  const [route, setRoute] = useState<Route>(() => ({ view: "list", kind, id: null }));

  return <TimerApp {...route} onNavigate={setRoute} />;
}

async function renderTimer(kind: TimerKind = "set") {
  render(<Harness kind={kind} />);

  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
  });
}

function seedSet(name: string) {
  createSet({ name, config: defaultSetConfig() });
}

function visibleLabels() {
  return agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== "closed")
    .map((entry) => entry.label);
}

test("an agent creates a set from the library", async () => {
  await renderTimer();

  const result = await agent.act({
    steps: [
      { ref: "Create set", action: "press" },
      { ref: "Name", action: "setValue", args: ["Tabata"] },
      { ref: "Rounds", action: "setValue", args: [8] },
      { ref: "Active Seconds", action: "setValue", args: [20] },
      { ref: "Save", action: "press" },
    ],
  });

  expect(result.error?.message).toBeUndefined();
  expect(
    readLibrary().sets.map((set) => [set.name, set.config.rounds, set.config.activeSec]),
  ).toEqual([["Tabata", 8, 20]]);
});

test("an agent builds a workout and reorders its sets", async () => {
  seedSet("Warm up");
  seedSet("Sprints");

  await renderTimer("workout");

  const result = await agent.act({
    steps: [
      { ref: "Build workout", action: "press" },
      { ref: "Name", action: "setValue", args: ["Morning"] },
      { ref: "Add set", action: "press" },
      { ref: "Add Warm up", action: "press" },
      { ref: "Add Sprints", action: "press" },
      { ref: "Choose sets", action: "press", args: ["Done"] },
      { ref: "Actions for set 2, Sprints", action: "press", args: ["Move up"] },
      { ref: "Save", action: "press" },
    ],
  });

  expect(result.error?.message).toBeUndefined();

  const { sets, workouts } = readLibrary();
  const nameOf = new Map(sets.map((set) => [set.id, set.name]));

  expect(workouts.map((w) => [w.name, w.slots.map((slot) => nameOf.get(slot.setId))])).toEqual([
    ["Morning", ["Sprints", "Warm up"]],
  ]);
});

test("an agent cannot delete a set without a person", async () => {
  seedSet("Tabata");

  await renderTimer();

  const result = await agent.act({
    steps: [{ ref: "More actions for Tabata", action: "press", args: ["Delete"] }],
  });

  expect(result.ok).toBe(false);
  expect(result.error?.message).toMatch(/person/i);
  expect(readLibrary().sets).toHaveLength(1);
});

test("an agent reads the running phase and pauses it", async () => {
  seedSet("Tabata");

  await renderTimer();

  const started = await agent.act({ steps: [{ ref: "Start Tabata", action: "press" }] });

  expect(started.error?.message).toBeUndefined();
  expect(visibleLabels()).toEqual(
    expect.arrayContaining(["Cancel workout", "Mute sounds", "Get ready", "Whole workout"]),
  );

  const paused = await agent.act({
    steps: [{ ref: "Pause workout", action: "setPressed", args: [true] }],
  });

  expect(paused.error?.message).toBeUndefined();
  expect(screen.getByText("Paused")).toBeTruthy();
  expect(screen.getByText("Resume")).toBeTruthy();
});
