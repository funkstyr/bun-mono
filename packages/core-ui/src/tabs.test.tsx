import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { Tabs, TabsList, TabsPanel, TabsTab } from "./tabs";

afterEach(cleanup);

function renderTabs() {
  render(
    <Tabs defaultValue="workouts">
      <TabsList aria-label="Timer views">
        <TabsTab value="workouts">Workouts</TabsTab>
        <TabsTab value="sets">Sets</TabsTab>
      </TabsList>

      <TabsPanel value="workouts">Workout list</TabsPanel>
      <TabsPanel value="sets">Set list</TabsPanel>
    </Tabs>,
  );
}

test("shows the selected tab's panel and switches on click", () => {
  renderTabs();

  expect(screen.getByRole("tab", { name: "Workouts" }).getAttribute("aria-selected")).toBe("true");
  expect(screen.getByRole("tabpanel").textContent).toBe("Workout list");

  fireEvent.click(screen.getByRole("tab", { name: "Sets" }));

  expect(screen.getByRole("tab", { name: "Sets" }).getAttribute("aria-selected")).toBe("true");
  expect(screen.getByRole("tabpanel").textContent).toBe("Set list");
});
