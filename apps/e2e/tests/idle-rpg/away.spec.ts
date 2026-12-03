import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../a11y";

// Mine copper ore takes 3 s per Completion (packages/idle-rpg/src/content/mining.ts).
const COPPER_MS = 3000;
const HOUR = 60 * 60 * 1000;
const T0 = new Date("2026-01-01T09:00:00Z");

// Starts mining and returns the page's clock right after, so absences are
// measured from the Action's start (the fake clock keeps ticking after install).
async function startMining(page: Page): Promise<number> {
  await page.clock.install({ time: T0 });

  await page.goto("idle");

  await page.getByRole("button", { name: "Start Mine copper ore" }).click();

  await expect(
    page.getByRole("progressbar", { name: "Active Action: Mine copper ore" }),
  ).toBeVisible();

  return page.evaluate(() => Date.now());
}

// Leaves the game, lets `ms` pass with no page running, then opens it again.
async function awayFor(page: Page, from: number, ms: number) {
  await page.goto("about:blank");

  await page.clock.setSystemTime(from + ms);

  await page.goto("idle");
}

function copperOre(page: Page) {
  return page.getByRole("meter", { name: "Copper ore in inventory" });
}

test("an hour away credits an hour of mining and shows the Away Summary", async ({ page }) => {
  const started = await startMining(page);

  await awayFor(page, started, HOUR);

  const mined = HOUR / COPPER_MS;
  const summary = page.getByRole("dialog", { name: "Away Summary" });

  await expect(summary).toBeVisible();
  await expect(summary).toContainText(`+${mined} Copper ore`);
  await expectNoSeriousA11yViolations(page, "idle: Away Summary dialog");

  await summary.getByRole("button", { name: "Continue" }).click();

  await expect(summary).toBeHidden();
  await expect(copperOre(page)).toHaveAttribute("aria-valuenow", String(mined));
  await expect(
    page.getByRole("progressbar", { name: "Active Action: Mine copper ore" }),
  ).toBeVisible();
});

test("a short absence is credited without the Away Summary", async ({ page }) => {
  const started = await startMining(page);

  await awayFor(page, started, 30_000);

  await expect(copperOre(page)).toHaveAttribute("aria-valuenow", String(30_000 / COPPER_MS));
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
