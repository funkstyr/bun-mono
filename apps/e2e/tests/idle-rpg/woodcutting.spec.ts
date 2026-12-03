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
