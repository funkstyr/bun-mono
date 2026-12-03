import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { defaultSetConfig } from "../schemas";
import type { TimerAppNavigate } from "../timer-app";
import { createSet, createWorkout } from "../timer-store";
import { RunnerHost, WorkoutRunnerHost } from "./runner-host";

afterEach(cleanup);

test("a set that isn't saved sends the runner back to the set list", () => {
  const onNavigate = vi.fn<TimerAppNavigate>();

  render(<RunnerHost setId="missing" onNavigate={onNavigate} />);

  expect(onNavigate).toHaveBeenCalledWith({ view: "list", kind: "set", id: null });
});

test("a saved workout runs its sets", () => {
  const set = createSet({ name: "Tabata", config: defaultSetConfig() });
  const workout = createWorkout({ name: "Morning", slots: [{ setId: set.id }] });
  const onNavigate = vi.fn<TimerAppNavigate>();

  render(<WorkoutRunnerHost workoutId={workout.id} onNavigate={onNavigate} />);

  expect(screen.getByRole("button", { name: "Cancel workout" })).toBeTruthy();
  expect(onNavigate).not.toHaveBeenCalled();
});

test("a workout whose set was deleted sends the runner back to the workout list", () => {
  const workout = createWorkout({ name: "Morning", slots: [{ setId: "gone" }] });
  const onNavigate = vi.fn<TimerAppNavigate>();

  render(<WorkoutRunnerHost workoutId={workout.id} onNavigate={onNavigate} />);

  expect(onNavigate).toHaveBeenCalledWith({ view: "list", kind: "workout", id: null });
});
