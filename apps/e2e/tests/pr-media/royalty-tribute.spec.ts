import { expect, test } from "@playwright/test";

import { finishSoloGame } from "../royalty/finish-game";
import { cardsTheTargetHolds, returnFromFan } from "../royalty/solo-tribute";
import { recordFlow } from "./media";

// A full solo Tribute on a phone, as the King: the banner, a rank then a suit, a hit landing in
// the hand, a miss, the return picked from the fan, then the bots' Queen tribute and the deal.
// The Joker's cards come from the save, so the asks are known hits (and one known miss).
test(
  "Royalty solo: a full Tribute on a phone",
  { tag: "@pr-media" },
  async ({ browser }, testInfo) => {
    test.setTimeout(120_000);

    const flow = await recordFlow(browser, testInfo, "royalty-tribute");
    const { page } = flow;

    await page.goto("royalty");
    await finishSoloGame(page, "king");
    await page
      .getByRole("dialog", { name: "Game over" })
      .getByRole("button", { name: "Next game" })
      .click();

    const picker = page.getByRole("region", { name: "Ask for a card" });

    await expect(picker).toBeVisible();
    await flow.snap("banner-and-ranks");

    const holds = await cardsTheTargetHolds(page, "king");
    const [first, second] = holds;

    if (first === undefined || second === undefined) {
      throw new Error("the Joker holds no cards");
    }

    // A miss first: a card neither you nor the Joker holds, if the picker offers one.
    const ranks = picker.getByRole("group", { name: "Rank to ask for" });

    const missRank = await ranks
      .getByRole("button")
      .and(page.locator(":enabled"))
      .last()
      .textContent();

    await ranks.getByRole("button", { name: missRank ?? "", exact: true }).click();
    await flow.snap("suits");

    const miss = picker
      .getByRole("button", { name: /^Ask for / })
      .and(page.locator(":enabled"))
      .filter({ hasNotText: new RegExp(holds.map((c) => `^${c}$`).join("|")) });

    if ((await miss.count()) > 0) {
      await miss.first().click();
      await page.waitForTimeout(600);
      await flow.snap("miss");
    } else {
      await picker.getByRole("button", { name: "Change rank" }).click();
    }

    await ranks.getByRole("button", { name: first.slice(0, -1), exact: true }).click();
    await page.getByRole("button", { name: `Ask for ${first}`, exact: true }).click();
    await page.waitForTimeout(600);
    await flow.snap("hit");

    await ranks.getByRole("button", { name: second.slice(0, -1), exact: true }).click();
    await page.getByRole("button", { name: `Ask for ${second}`, exact: true }).click();
    await expect(page.getByRole("listbox", { name: /^Cards to return/ })).toBeVisible();
    await flow.snap("return");

    await returnFromFan(page, 2);
    await page.waitForTimeout(800);
    await flow.snap("queen-tribute");

    await expect(page.getByText(/ tribute$/)).toBeHidden({ timeout: 15_000 });
    await flow.snap("dealt");

    await flow.finish();
  },
);
