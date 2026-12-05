import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { expectNoSeriousA11yViolations, settleAnimations } from "../a11y";
import { takeTurn } from "../rooms/guests";
import { logTicker } from "../royalty/log-sheet";
import { dragTouch } from "../touch";
import { expectNoHorizontalOverflow, expectTapTargets, testInEachTheme } from "./layout";

async function openLog(page: Page): Promise<Locator> {
  await logTicker(page).click();

  const sheet = page.getByRole("dialog", { name: "Play log" });

  await expect(sheet).toBeVisible();
  await settleAnimations(page);

  return sheet;
}

// The sheet shows (and takes presses) only above the dock's top: it covers the Table, not the
// dock. Its viewport ends there and clips the part of the sheet below.
async function expectAboveDock(page: Page) {
  const sheetBox = await page.locator('[data-slot="drawer-viewport"]').boundingBox();
  const dockBox = await page.locator("[data-royalty-dock]").boundingBox();

  expect(sheetBox, "the sheet isn't rendered").not.toBeNull();
  expect(dockBox, "the dock isn't rendered").not.toBeNull();
  expect(Math.round((sheetBox?.y ?? 0) + (sheetBox?.height ?? 0))).toBeLessThanOrEqual(
    Math.round(dockBox?.y ?? 0) + 1,
  );
}

// What a tap at the middle of `target` lands on is `target` itself: nothing covers it.
async function expectUncovered(target: Locator, context: string) {
  const covered = await target.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);

    return hit === null || !el.contains(hit);
  });

  expect(covered, `${context} is covered`).toBe(false);
}

// Below 640px the play log is a sheet over the Table, opened from the ticker: it rests on the
// dock, so the hand and Pass/Play stay usable, and closes on Escape, a press on the Table or a
// swipe down.
testInEachTheme("Royalty's play log is a sheet above the dock on a phone", async (page) => {
  await page.goto("royalty");
  await expect(page.getByText("Your turn", { exact: true })).toBeVisible({ timeout: 30_000 });

  // The side panel is gone; the ticker shows the newest event.
  await expect(page.getByRole("button", { name: /^Play log/ })).toBeHidden();
  await expect(logTicker(page)).toBeVisible();

  const sheet = await openLog(page);

  await expectAboveDock(page);
  await expect(sheet.getByRole("tab")).toHaveCount(0);
  await expect(sheet.getByRole("region", { name: "Play log entries" })).toBeVisible();

  await expectNoHorizontalOverflow(page, "the Log sheet");
  await expectTapTargets(sheet, "the Log sheet");
  await expectNoSeriousA11yViolations(page, "the Log sheet");

  // Your turn while it's open: the hand and Pass/Play are uncovered and play goes on.
  const play = page.getByRole("button", { name: "Play cards", exact: true });

  await expectUncovered(play, "Play cards");
  await expectUncovered(page.getByRole("button", { name: "Pass", exact: true }), "Pass");

  const hand = page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option");

  await expectUncovered(hand.first(), "the hand's first card");
  await expectUncovered(hand.last(), "the hand's last card");

  const logged = await sheet.getByRole("listitem").count();

  await takeTurn(page);
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("listitem")).not.toHaveCount(logged);

  // From inside the sheet, Escape closes it and hands focus back to the ticker.
  await sheet.getByRole("region", { name: "Play log entries" }).focus();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(logTicker(page)).toBeFocused();

  // A press on the Table closes it.
  await openLog(page);
  await page.getByRole("meter").first().click();
  await expect(sheet).toBeHidden();
});

testInEachTheme("a swipe down on the Log sheet closes it", async (page) => {
  await page.goto("royalty");

  const sheet = await openLog(page);
  const box = await sheet.boundingBox();

  await dragTouch(page, { x: (box?.x ?? 0) + 40, y: (box?.y ?? 0) + 30 }, 400);
  await expect(sheet).toBeHidden();
});
