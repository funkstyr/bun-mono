import { expect, test } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../a11y";

test("creates an inline workout, runs it, and reaches the done screen", async ({ page }) => {
  // The engine ticks on setInterval + Date.now(); a fake clock lets the test
  // fast-forward through the prep/active phases instead of waiting ~10s.
  await page.clock.install();
  await page.goto("timer");

  await expect(page.getByText("No workouts yet")).toBeVisible();
  await expectNoSeriousA11yViolations(page, "timer: empty Workouts list");

  // Saving a set always returns to the Sets list, so create the set first
  // and build the workout afterwards — keeps the flow linear.
  await page.getByRole("tab", { name: "Sets" }).click();
  await page.getByRole("button", { name: "Create set" }).click();

  await expect(page.getByRole("heading", { name: "New set" })).toBeVisible();
  await page.getByLabel("Name").fill("Quick");
  await page.getByLabel("Rounds").fill("1");
  await page.getByLabel("Prep (seconds)").fill("0");
  await page.getByLabel("Active Seconds").fill("5");
  await page.getByLabel("Rest Seconds").fill("0");
  await expectNoSeriousA11yViolations(page, "timer: set editor");

  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("button", { name: "Start Quick" })).toBeVisible();

  // Workout-level prep guarantees a GET READY → ACTIVE transition.
  await page.getByRole("tab", { name: "Workouts" }).click();
  await page.getByRole("button", { name: "Build workout" }).click();

  await expect(page.getByRole("heading", { name: "New workout" })).toBeVisible();
  await page.getByLabel("Name").fill("E2E");
  await page.getByLabel("Prep (seconds)").fill("5");
  await page.getByLabel("Repeats").fill("1");

  await page.getByRole("button", { name: "Add set" }).click();
  await expect(page.getByRole("heading", { name: "Choose sets" })).toBeVisible();
  await expectNoSeriousA11yViolations(page, "timer: Choose sets picker");
  await page.getByRole("button", { name: "Add Quick" }).click();
  await page.getByRole("button", { name: "Done" }).click();

  await page.getByRole("button", { name: "Save" }).click();

  await page.getByRole("button", { name: "Start E2E" }).click();

  await expect(page.getByText("GET READY", { exact: true })).toBeVisible();

  await page.clock.runFor(5000);
  await expect(page.getByText("ACTIVE", { exact: true })).toBeVisible();
  await expectNoSeriousA11yViolations(page, "timer: running workout");

  await page.clock.runFor(5000);
  await expect(page.getByRole("button", { name: "Repeat" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Done" })).toBeVisible();
  await expectNoSeriousA11yViolations(page, "timer: done screen");
});
