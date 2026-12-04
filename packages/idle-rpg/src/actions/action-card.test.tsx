import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import type { Action } from "../content/action";
import { getAction } from "../content/catalog";
import type { StartRefusal } from "../engine/engine";
import { ActionCard } from "./action-card";

const LOCKED = getAction("smith-bronze-pickaxe");
const LEVEL_6: StartRefusal = { kind: "level", level: 6 };

afterEach(() => {
  cleanup();
});

test("a locked Action card shows its Level Requirement and won't start", () => {
  const onStart = vi.fn<(action: Action) => void>();

  render(
    <ActionCard
      action={LOCKED}
      running={false}
      intervalMs={LOCKED.intervalMs}
      refusal={LEVEL_6}
      onStart={onStart}
    />,
  );

  const start = screen.getByRole("button", { name: "Start Smith bronze pickaxe" });

  start.click();

  expect(screen.getByText("Locked until Level 6")).toBeDefined();
  expect(screen.getByText("Lv 6")).toBeDefined();
  expect(start.getAttribute("aria-disabled")).toBe("true");
  expect(onStart).not.toHaveBeenCalled();
});

test("an unlocked Action card starts its Action", () => {
  const onStart = vi.fn<(action: Action) => void>();

  render(
    <ActionCard
      action={LOCKED}
      running={false}
      intervalMs={LOCKED.intervalMs}
      refusal={null}
      onStart={onStart}
    />,
  );

  screen.getByRole("button", { name: "Start Smith bronze pickaxe" }).click();

  expect(onStart).toHaveBeenCalledWith(LOCKED);
});
