import { expect, test } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../a11y";

// Chop oak takes 3 s per Completion (packages/idle-rpg/src/content/woodcutting.ts).
const OAK_MS = 3000;

test("chopping oak fills the inventory with oak logs and raises Woodcutting", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-01T09:00:00Z") });

  await page.goto("idle");

  await page.getByRole("tab", { name: "Woodcutting" }).click();

  await expect(page.getByRole("meter", { name: "Woodcutting level" })).toHaveAttribute(
    "aria-valuenow",
    "1",
  );

  await page.getByRole("button", { name: "Start Chop oak" }).click();

  await expect(page.getByRole("progressbar", { name: "Active Action: Chop oak" })).toBeVisible();
  await expectNoSeriousA11yViolations(page, "idle: Woodcutting with an Active Action");

  await page.clock.runFor(3 * OAK_MS);

  await expect(page.getByRole("meter", { name: "Oak log in inventory" })).toHaveAttribute(
    "aria-valuenow",
    "3",
  );
});

// Mining and smelting take 3 s per Completion; nine bronze bars (8 XP each)
// reach Smithing Level 2, where the bronze axe unlocks.
const GATHER_MS = 3000;
const BARS_TO_LEVEL_2 = 9;
const SMITH_AXE_MS = 3500;

test("smithing a bronze axe shortens every Woodcutting interval", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-01T09:00:00Z") });

  await page.goto("idle");

  for (const ore of ["copper ore", "tin ore"]) {
    await page.getByRole("button", { name: `Start Mine ${ore}` }).click();
    await page.clock.runFor(BARS_TO_LEVEL_2 * GATHER_MS);
  }

  await page.getByRole("tab", { name: "Smithing" }).click();
  await page.getByRole("button", { name: "Start Smelt bronze bar" }).click();
  await page.clock.runFor(BARS_TO_LEVEL_2 * GATHER_MS);

  await page.getByRole("tab", { name: "Bronze" }).click();
  await page.getByRole("button", { name: "Start Smith bronze axe" }).click();
  await page.clock.runFor(SMITH_AXE_MS);

  await expect(page.getByRole("meter", { name: "Bronze axe in inventory" })).toHaveAttribute(
    "aria-valuenow",
    "1",
  );

  await page.getByRole("tab", { name: "Woodcutting" }).click();

  const oak = page
    .locator("[data-slot=card]")
    .filter({ has: page.getByRole("button", { name: "Start Chop oak" }) });

  await expect(oak).toContainText("2.7 s");
});
