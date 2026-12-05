import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../a11y";
import { openGameActions } from "../game-actions";
import { leadNow } from "../royalty/lead-now";
import { expectNoHorizontalOverflow, expectTapTargets, testInEachTheme } from "./layout";

const TURN_MS = 20_000;

declare global {
  interface Window {
    vibrations?: Array<VibratePattern>;
  }
}

// Records each `navigator.vibrate` call in `window.vibrations` (Chromium's own does nothing
// without a motor), or takes vibrate away, as on iOS.
async function stubVibrate(page: Page, { supported }: { supported: boolean }): Promise<void> {
  await page.addInitScript((has) => {
    if (!has) {
      Reflect.deleteProperty(Navigator.prototype, "vibrate");

      return;
    }

    window.vibrations = [];

    Navigator.prototype.vibrate = (pattern: VibratePattern) => {
      window.vibrations?.push(pattern);

      return true;
    };
  }, supported);
}

function vibrations(page: Page): Promise<Array<VibratePattern>> {
  return page.evaluate(() => window.vibrations ?? []);
}

function hand(page: Page) {
  return page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option");
}

async function dealt(page: Page): Promise<void> {
  await page.goto("royalty");
  await expect(hand(page)).not.toHaveCount(0);
}

function vibrateSwitch(page: Page) {
  return page.getByRole("switch", { name: "Vibrate" });
}

testInEachTheme(
  "Vibrate is an opt-in switch in the Game actions, kept after a reload",
  async (page) => {
    await stubVibrate(page, { supported: true });
    await dealt(page);

    const sheet = await openGameActions(page);

    await expect(vibrateSwitch(page)).toHaveAttribute("aria-checked", "false");
    await expectNoHorizontalOverflow(page, "Royalty Game actions with Vibrate");
    await expectTapTargets(sheet, "Royalty Game actions with Vibrate");
    await expectNoSeriousA11yViolations(page, "Royalty Game actions with Vibrate");

    await vibrateSwitch(page).click();
    await expect(vibrateSwitch(page)).toHaveAttribute("aria-checked", "true");

    // The sheet stays open: a setting isn't an action.
    await expect(sheet).toBeVisible();

    await page.reload();
    await openGameActions(page);
    await expect(vibrateSwitch(page)).toHaveAttribute("aria-checked", "true");
  },
);

test("with Vibrate on, the phone buzzes when it becomes your turn again", async ({ page }) => {
  test.setTimeout(60_000);

  const errors: Array<string> = [];

  page.on("pageerror", (error) => errors.push(error.message));

  await stubVibrate(page, { supported: true });
  await dealt(page);
  await openGameActions(page);
  await vibrateSwitch(page).click();
  await page.keyboard.press("Escape");

  // Your lead after a reload: already your turn, so no buzz for it.
  await leadNow(page);
  await expect(page.getByText("Your turn", { exact: true })).toBeVisible();
  expect(await vibrations(page)).toEqual([]);

  await hand(page).first().click();
  await page.getByRole("button", { name: "Play single", exact: true }).click();

  // The bots play round to you again.
  await expect.poll(() => vibrations(page), { timeout: TURN_MS }).toEqual([40]);
  expect(errors).toEqual([]);
});

test("a browser without vibrate (iOS) has no Vibrate switch and no errors", async ({ page }) => {
  const errors: Array<string> = [];

  page.on("pageerror", (error) => errors.push(error.message));

  await stubVibrate(page, { supported: false });
  await dealt(page);
  await openGameActions(page);

  await expect(page.getByRole("button", { name: "Rules", exact: true })).toBeVisible();
  await expect(vibrateSwitch(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});
