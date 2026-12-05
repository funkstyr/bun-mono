import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { expectNoSeriousA11yViolations, settleAnimations } from "../a11y";
import { finishSoloGame } from "../royalty/finish-game";
import { expectNoHorizontalOverflow, expectTapTargets, testInEachTheme } from "./layout";

function results(page: Page) {
  return page.getByRole("dialog", { name: "Game over" });
}

testInEachTheme(
  "a solo Game ends in a results sheet, and Next game deals the next one",
  async (page) => {
    await page.goto("royalty");
    await finishSoloGame(page, "king");

    const sheet = results(page);

    await expect(sheet).toBeVisible();
    await settleAnimations(page);

    // King first, the Player's own row marked, then what it means for the next Tribute.
    await expect(sheet.getByRole("listitem").first()).toContainText("YouKing");
    await expect(sheet.locator('[aria-current="true"]')).toContainText("You");
    await expect(sheet.getByText(/^Next game: you ask \w+ \(Joker\) for 2 cards$/)).toBeVisible();
    await expect(sheet.getByText("You're King!")).toBeVisible();
    await expect(page.getByTestId("king-confetti")).toBeAttached();

    await expectNoHorizontalOverflow(page, "Royalty results sheet");
    await expectTapTargets(sheet, "Royalty results sheet");
    await expectNoSeriousA11yViolations(page, "Royalty results sheet");

    // Bots wait for the Player: the results stay until Next game.
    await page.waitForTimeout(2000);
    await expect(sheet).toBeVisible();

    await sheet.getByRole("button", { name: "Next game" }).click();

    await expect(sheet).toBeHidden();
    await expect(page.getByText(/ tribute$/)).toBeVisible();
  },
);

testInEachTheme("a Queen's results sparkle, without confetti", async (page) => {
  await page.goto("royalty");
  await finishSoloGame(page, "queen");

  await expect(results(page).getByText("Queen. Nicely done!")).toBeVisible();
  await expect(page.getByTestId("queen-sparkle")).toBeAttached();
  await expect(page.getByTestId("king-confetti")).toHaveCount(0);
});

testInEachTheme("closing the results leaves Next game on the Table", async (page) => {
  await page.goto("royalty");
  await finishSoloGame(page, "joker");

  const sheet = results(page);

  await expect(sheet.getByText("Joker — better luck next round")).toBeVisible();
  await expect(page.getByTestId("king-confetti")).toHaveCount(0);

  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toBeHidden();

  await page.getByRole("button", { name: "Results" }).click();
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  await page.getByRole("button", { name: "Next game" }).click();
  await expect(page.getByText(/ tribute$/)).toBeVisible();
});
