import { expect, test } from "@playwright/test";

import { finishSoloGame } from "../royalty/finish-game";
import { recordFlow } from "./media";

// The end of a solo Game: the results as a King, then Next game into the Tribute; then a
// Queen's finish. The Game is ended through the save, so the flow is the results alone.
test("Royalty solo: the results sheet", { tag: "@pr-media" }, async ({ browser }, testInfo) => {
  test.setTimeout(120_000);

  const flow = await recordFlow(browser, testInfo, "royalty-results");
  const { page } = flow;

  await page.goto("royalty");
  await finishSoloGame(page, "king");
  await expect(page.getByRole("dialog", { name: "Game over" })).toBeVisible();
  await page.waitForTimeout(1500);
  await flow.snap("king");

  await page.getByRole("button", { name: "Next game" }).click();
  await expect(page.getByText(/ tribute$/)).toBeVisible();
  await flow.snap("next-game-tribute");

  // A fresh Session for the next finish.
  await page.evaluate(() => window.localStorage.removeItem("royalty:session"));
  await page.goto("royalty");
  await finishSoloGame(page, "queen");
  await expect(page.getByRole("dialog", { name: "Game over" })).toBeVisible();
  await page.waitForTimeout(800);
  await flow.snap("queen");

  await finishSoloGame(page, "joker");
  await expect(page.getByRole("dialog", { name: "Game over" })).toBeVisible();
  await flow.snap("joker");

  await flow.finish();
});
