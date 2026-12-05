import { expect, test } from "@playwright/test";

import { finishSoloGame } from "./finish-game";
import { askOnGrid, cardsTheTargetHolds, returnFromFan } from "./solo-tribute";

test.use({ viewport: { width: 1024, height: 768 } });

test("at 1024px the King asks on the 52-card grid and returns from the fan", async ({ page }) => {
  await page.goto("royalty");
  await finishSoloGame(page, "king");
  await page
    .getByRole("dialog", { name: "Game over" })
    .getByRole("button", { name: "Next game" })
    .click();

  // The grid as before, and no phone picker.
  await expect(
    page.getByRole("group", { name: "Cards to ask for" }).getByRole("button"),
  ).toHaveCount(52);
  await expect(page.getByRole("region", { name: "Ask for a card" })).toBeHidden();
  await expect(
    page.getByText(/^You \(King\) ask \w+ \(Joker\) for a card — 0 of 2 received$/),
  ).toBeVisible();

  const [first, second] = await cardsTheTargetHolds(page, "king");

  if (first === undefined || second === undefined) {
    throw new Error("the Joker holds no cards");
  }

  await askOnGrid(page, first);
  await expect(page.getByRole("button", { name: `${first} received` })).toBeVisible();
  await askOnGrid(page, second);

  await returnFromFan(page, 2);
  await expect(page.getByText(/ tribute$/)).toBeHidden({ timeout: 15_000 });
  await expect(page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option")).toHaveCount(
    13,
  );
});
