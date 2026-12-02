import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import type { Action } from "../content/action";
import { getAction } from "../content/catalog";
import type { StartRefusal } from "../engine/engine";
import { ActionCard } from "./action-card";

// Tier 1 has no locked Actions yet, so lock one by hand.
const LOCKED = { ...getAction("mine-copper-ore"), levelRequirement: 15 };
const LEVEL_15: StartRefusal = { kind: "level", level: 15 };

afterEach(() => {
  cleanup();
});

test("a locked Action card shows its Level Requirement and won't start", () => {
  const onStart = vi.fn<(action: Action) => void>();

  render(<ActionCard action={LOCKED} running={false} refusal={LEVEL_15} onStart={onStart} />);

  const start = screen.getByRole("button", { name: "Start Mine copper ore" });

  start.click();

  expect(screen.getByText("Locked until Level 15")).toBeDefined();
  expect(start.getAttribute("aria-disabled")).toBe("true");
  expect(onStart).not.toHaveBeenCalled();
});

test("an unlocked Action card starts its Action", () => {
  const onStart = vi.fn<(action: Action) => void>();

  render(<ActionCard action={LOCKED} running={false} refusal={null} onStart={onStart} />);

  screen.getByRole("button", { name: "Start Mine copper ore" }).click();

  expect(onStart).toHaveBeenCalledWith(LOCKED);
});
