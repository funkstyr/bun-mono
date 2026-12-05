import { expect, test } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../a11y";
import { allGameActions, chooseGameAction, gameAction, openGameActions } from "../game-actions";

// On a wide screen the site header stays and the game's title row keeps its actions in the
// Game actions menu, a popover under its button.
test("on a wide screen Royalty's actions sit in a Game actions popover", async ({ page }) => {
  await page.goto("royalty");
  await expect(page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option")).toHaveCount(
    13,
  );

  await expect(page.locator("[data-site-header]")).toBeVisible();
  await expect(page.getByRole("button", { name: "Restart" })).toHaveCount(0);

  const menu = await openGameActions(page);

  await expect(allGameActions(menu)).toHaveText(["Rules", "Restart", "End session"]);
  await expectNoSeriousA11yViolations(page, "Royalty Game actions popover");

  await gameAction(menu, "Rules").click();
  await expect(page.getByRole("dialog", { name: "How to play Royalty" })).toBeVisible();
  await page.keyboard.press("Escape");

  await chooseGameAction(page, "End session");
  await expect(page.getByText("No active session.")).toBeVisible();
});
