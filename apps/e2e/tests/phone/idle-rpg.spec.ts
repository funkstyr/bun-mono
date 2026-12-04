import { expect } from "@playwright/test";

import { expectNoHorizontalOverflow, expectTapTargets, testInEachTheme } from "./layout";

testInEachTheme("the Idle RPG Action grid fits a phone with full-size controls", async (page) => {
  await page.clock.install({ time: new Date("2026-01-01T09:00:00Z") });
  await page.goto("idle");

  await page.getByRole("tab", { name: "Woodcutting" }).click();
  await page.getByRole("button", { name: "Start Chop oak" }).click();

  await expect(page.getByRole("progressbar", { name: "Active Action: Chop oak" })).toBeVisible();

  // Every tree above Level 1 is locked; its Start stays focusable and names the Level.
  const starwood = page.getByRole("button", { name: "Start Chop starwood" });

  await starwood.focus();

  await expect(starwood).toBeFocused();
  await expect(starwood).toHaveAttribute("aria-disabled", "true");
  await expect(starwood).toHaveAccessibleDescription("Locked until Level 90");

  await expectNoHorizontalOverflow(page, "Woodcutting with an Active Action");
  await expectTapTargets(page.getByRole("main"), "Woodcutting with an Active Action");

  // Smithing has refusals ("Not enough …") and a second row of tabs.
  await page.getByRole("tab", { name: "Smithing" }).click();

  await expect(page.getByText(/^Not enough /).first()).toBeVisible();

  await expectNoHorizontalOverflow(page, "Smithing");
  await expectTapTargets(page.getByRole("main"), "Smithing");
});
