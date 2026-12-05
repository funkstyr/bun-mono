import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../a11y";
import { allGameActions, gameAction, openGameActions } from "../game-actions";
import { expectNoHorizontalOverflow, expectTapTargets, testInEachTheme } from "./layout";

// Before the merged header the first opponent Seat sat this far down a 375px phone: the site
// header, then the title over a wrapped row of Rules, Restart and End session.
const TABLE_TOP_BEFORE_PX = 242;

async function dealt(page: Page) {
  await page.goto("royalty");
  await expect(
    page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option"),
  ).not.toHaveCount(0);
}

testInEachTheme("Royalty on a phone has one slim header bar over the Table", async (page) => {
  await dealt(page);

  const bar = page.locator("[data-game-header]");

  // The site header steps aside: the game header is the only bar, at the very top.
  await expect(page.locator("[data-site-header]")).toBeHidden();
  await expect(bar.getByRole("heading", { level: 1, name: "Royalty" })).toBeVisible();
  await expect(bar.getByText(/^Game \d+$/)).toBeVisible();
  await expect(bar.getByRole("button", { name: "Sections" })).toBeVisible();
  await expect(bar.getByRole("button", { name: "Game actions" })).toBeVisible();

  const barBox = await bar.boundingBox();

  expect(barBox?.y).toBe(0);
  expect(barBox?.height).toBeLessThanOrEqual(64);

  // The Table starts at least 120px higher than it did under two headers.
  const tableTop = (await page.getByRole("meter").first().boundingBox())?.y ?? Infinity;

  expect(tableTop).toBeLessThanOrEqual(TABLE_TOP_BEFORE_PX - 120);

  await expectNoHorizontalOverflow(page, "Royalty table");
  await expectTapTargets(bar, "Royalty header");
  await expectTapTargets(page.getByRole("region", { name: "Your seat" }), "Your seat");
});

testInEachTheme("Royalty's Game actions open as a sheet of full-size items", async (page) => {
  await dealt(page);

  const menu = await openGameActions(page);

  await expect(allGameActions(menu)).toHaveText(["Rules", "Restart", "End session"]);

  // A sheet: against the bottom edge, full width.
  const box = await menu.boundingBox();
  const viewport = page.viewportSize();

  expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBeGreaterThanOrEqual(
    (viewport?.height ?? 0) - 1,
  );

  await expectNoHorizontalOverflow(page, "Royalty Game actions");
  await expectTapTargets(menu, "Royalty Game actions");
  await expectNoSeriousA11yViolations(page, "Royalty Game actions");

  await gameAction(menu, "End session").click();
  await expect(page.getByText("No active session.")).toBeVisible();
});

for (const [path, title] of [
  ["tic-tac-toe", "Tic-tac-toe"],
  ["idle", "Idle RPG"],
  ["timer", "Workout Timer"],
] as const) {
  testInEachTheme(`${title} on a phone has the same one header bar`, async (page) => {
    await page.goto(path);

    const bar = page.locator("[data-game-header]");

    await expect(bar.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.locator("[data-site-header]")).toBeHidden();
    expect((await bar.boundingBox())?.y).toBe(0);

    await expectNoHorizontalOverflow(page, `${title} header`);
    await expectTapTargets(bar, `${title} header`);
  });
}
