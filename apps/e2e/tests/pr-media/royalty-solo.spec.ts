import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { chooseGameAction } from "../game-actions";
import { recordFlow } from "./media";

const TURN_MS = 20_000;

function hand(page: Page) {
  return page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option");
}

function playable(page: Page) {
  return hand(page).and(page.locator(':not([aria-disabled="true"])'));
}

// Plays one of the human's turns: the first playable card, else a pass.
async function takeTurn(page: Page): Promise<void> {
  await expect(page.getByText("Your turn", { exact: true })).toBeVisible({ timeout: TURN_MS });

  if ((await playable(page).count()) === 0) {
    await page.getByRole("button", { name: "Pass", exact: true }).click();

    return;
  }

  await playable(page).first().click();
  await page.getByRole("button", { name: "Play single", exact: true }).click();
}

test(
  "Royalty solo: deal, select, mid-Game, Rules",
  { tag: "@pr-media" },
  async ({ browser }, testInfo) => {
    test.setTimeout(120_000);

    const flow = await recordFlow(browser, testInfo, "royalty-solo");
    const { page } = flow;

    await page.goto("royalty");
    await expect(hand(page)).toHaveCount(13);
    await flow.snap("deal");

    // Pass until a turn where some card can be played, so there is one to select.
    await expect
      .poll(
        async () => {
          await expect(page.getByText("Your turn", { exact: true })).toBeVisible({
            timeout: TURN_MS,
          });

          if ((await playable(page).count()) > 0) {
            return true;
          }

          await page.getByRole("button", { name: "Pass", exact: true }).click();

          return false;
        },
        { timeout: 90_000 },
      )
      .toBe(true);

    await playable(page).first().click();
    await flow.snap("card-selected");

    await page.getByRole("button", { name: "Play single", exact: true }).click();

    for (let turn = 0; turn < 3; turn++) {
      await takeTurn(page);
    }

    await expect(hand(page)).not.toHaveCount(13);
    await flow.snap("mid-game");

    await chooseGameAction(page, "Rules");
    await expect(page.getByRole("dialog", { name: "How to play Royalty" })).toBeVisible();
    await flow.snap("rules");

    await page.keyboard.press("Escape");
    await flow.finish();
  },
);
