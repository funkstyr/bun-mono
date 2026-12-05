import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { expectNoSeriousA11yViolations, settleAnimations } from "../a11y";
import { chooseGameAction, gameActionsButton } from "../game-actions";
import { dragTouch } from "../touch";
import { expectNoHorizontalOverflow, expectTapTargets, testInEachTheme } from "./layout";

async function openRules(page: Page): Promise<Locator> {
  await chooseGameAction(page, "Rules");

  const sheet = page.getByRole("dialog", { name: "How to play Royalty" });

  await expect(sheet).toBeVisible();
  await settleAnimations(page);

  return sheet;
}

testInEachTheme("Royalty's Rules open as a bottom sheet on a phone", async (page) => {
  await page.goto("royalty");

  const actionsButton = gameActionsButton(page);

  await expect(actionsButton).toBeVisible();

  const sheet = await openRules(page);
  const viewport = page.viewportSize();
  const box = await sheet.boundingBox();

  // Rests against the bottom edge, full width.
  expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(viewport?.height);
  expect(Math.round(box?.width ?? 0)).toBe(viewport?.width);

  await expectNoHorizontalOverflow(page, "Royalty Rules sheet");
  await expectTapTargets(sheet, "Royalty Rules sheet");
  await expectNoSeriousA11yViolations(page, "Royalty Rules sheet");

  // The last section is reachable; the sheet stays open.
  const lastSection = sheet.getByRole("heading", { name: "After the game" });

  await lastSection.scrollIntoViewIfNeeded();
  await expect(lastSection).toBeInViewport();
  await expect(sheet).toBeVisible();

  // Its Close button closes it and hands focus back to the Game actions button it came from.
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toBeHidden();
  await expect(actionsButton).toBeFocused();

  // Escape closes it too.
  await openRules(page);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});

testInEachTheme("a swipe down on the Rules sheet closes it", async (page) => {
  await page.goto("royalty");

  const sheet = await openRules(page);
  const box = await sheet.boundingBox();
  const viewportHeight = page.viewportSize()?.height ?? 0;

  // From the grip at the top of the sheet, most of the way to the bottom of the screen.
  await dragTouch(
    page,
    { x: (box?.x ?? 0) + (box?.width ?? 0) / 2, y: (box?.y ?? 0) + 12 },
    viewportHeight,
  );

  await expect(sheet).toBeHidden();
  await expect(page.getByRole("listbox", { name: /^Your hand/ })).toBeVisible();
});

test.describe("on a short phone", () => {
  test.use({ viewport: { width: 375, height: 460 } });

  test("dragging the scrolled Rules text scrolls it back instead of closing the sheet", async ({
    page,
  }) => {
    await page.goto("royalty");

    const sheet = await openRules(page);
    const text = sheet.getByRole("region", { name: "Rules text" });

    // Taller than the screen allows: the text scrolls inside the sheet.
    const scrolled = await text.evaluate((el) => {
      el.scrollTop = el.scrollHeight;

      return el.scrollTop;
    });

    expect(scrolled).toBeGreaterThan(0);
    await expectNoSeriousA11yViolations(page, "Royalty Rules sheet, scrolling");

    const box = await text.boundingBox();

    await dragTouch(page, { x: (box?.x ?? 0) + 40, y: (box?.y ?? 0) + 20 }, 30);
    await settleAnimations(page);

    await expect(sheet).toBeVisible();
    expect(await text.evaluate((el) => el.scrollTop)).toBeLessThan(scrolled);
  });
});
