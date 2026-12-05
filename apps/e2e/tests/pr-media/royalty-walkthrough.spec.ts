import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { newRoomSlug, playTributeUntilDealt, playUntilGameEnds, takeTurn } from "../rooms/guests";
import { finishSoloGame } from "../royalty/finish-game";
import { leadNow } from "../royalty/lead-now";
import { logTicker } from "../royalty/log-sheet";
import { askOnPhone, cardsTheTargetHolds, returnFromFan } from "../royalty/solo-tribute";
import { recordFlow } from "./media";

// PRD #228's closing walkthrough of Royalty on a phone, solo and online: the deal, play, the
// results, the Tribute and the next deal, with motion on. `bun pr-media --pr 228 --label
// walkthrough --grep walkthrough` posts it on the PRD beside its "before" set.

const TURN_MS = 20_000;

function hand(page: Page) {
  return page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option");
}

function yourTurn(page: Page) {
  return page.getByText("Your turn", { exact: true });
}

// Plays the Player's turns (passing when allowed) until they have played `plays` times.
async function playCards(page: Page, plays: number): Promise<void> {
  let played = 0;

  await expect
    .poll(
      async () => {
        if (await yourTurn(page).isVisible()) {
          const before = await hand(page).count();

          await takeTurn(page);
          await expect(yourTurn(page)).toBeHidden({ timeout: TURN_MS });

          played += (await hand(page).count()) < before ? 1 : 0;
        }

        return played >= plays;
      },
      { timeout: 90_000 },
    )
    .toBe(true);
}

test(
  "Royalty walkthrough solo: deal, play, results, Tribute, next deal",
  {
    tag: "@pr-media",
  },
  async ({ browser }, testInfo) => {
    test.setTimeout(180_000);

    const flow = await recordFlow(browser, testInfo, "royalty-walkthrough-solo");
    const { page } = flow;

    await page.goto("royalty");
    await expect(hand(page)).toHaveCount(13);
    await flow.snap("deal");

    // A lead of the Player's, through the save, then the bots answer it.
    await leadNow(page);
    await expect(yourTurn(page)).toBeVisible({ timeout: TURN_MS });
    await hand(page).first().click();
    await flow.snap("card-selected");
    await page.getByRole("button", { name: "Play single", exact: true }).click();
    await expect(yourTurn(page)).toBeHidden();
    await page.waitForTimeout(1500);
    await flow.snap("play");

    await logTicker(page).click();
    await expect(page.getByRole("dialog", { name: "Play log" })).toBeVisible();
    await flow.snap("log-sheet");
    await page.keyboard.press("Escape");

    // The rest of the Game through the save, finishing King, so the Tribute is the Player's to ask.
    await finishSoloGame(page, "king");
    // The reload keeps the scroll the Log sheet's ticker left; the Table starts at the top.
    await page.evaluate(() => window.scrollTo(0, 0));

    const results = page.getByRole("dialog", { name: "Game over" });

    await expect(results).toBeVisible();
    await flow.snap("results");

    await results.getByRole("button", { name: "Next game" }).click();
    await expect(page.getByRole("region", { name: "Ask for a card" })).toBeVisible();
    await flow.snap("tribute-ask");

    const [first, second] = await cardsTheTargetHolds(page, "king");

    if (first === undefined || second === undefined) {
      throw new Error("the Joker holds no cards");
    }

    await askOnPhone(page, first);
    await expect(hand(page)).toHaveCount(14);
    await page.waitForTimeout(600);
    await flow.snap("tribute-hit");

    await askOnPhone(page, second);
    await expect(page.getByRole("listbox", { name: /^Cards to return/ })).toBeVisible();
    await flow.snap("tribute-return");

    await returnFromFan(page, 2);
    await expect(page.getByText(/ tribute$/)).toBeHidden({ timeout: 15_000 });
    await expect(hand(page)).toHaveCount(13);
    await flow.snap("next-deal");

    await flow.finish();
  },
);

test(
  "Royalty walkthrough online: deal, play, results, Tribute, next deal",
  {
    tag: "@pr-media",
  },
  async ({ browser }, testInfo) => {
    test.setTimeout(420_000);

    const flow = await recordFlow(browser, testInfo, "royalty-walkthrough-online");
    const host = flow.page;
    const guest = await flow.other();
    const slug = newRoomSlug();

    for (const page of [host, guest]) {
      await page.goto(`royalty/m/${slug}`);
      await page.getByRole("button", { name: "Take a seat" }).click();
      await expect(page.getByText(/^You're in the \w+ Seat/)).toBeVisible();
    }

    await host.getByRole("button", { name: "Deal the first Game" }).click();
    await expect(hand(host)).toHaveCount(13);
    await flow.snap("deal");

    // The guest's turns are played for them as they come, until the host has played a card.
    const guestPlays = (async () => {
      const until = Date.now() + 90_000;

      while (Date.now() < until && (await hand(host).count()) > 12) {
        if (await yourTurn(guest).isVisible()) {
          await takeTurn(guest);
        }

        await guest.waitForTimeout(150);
      }
    })();

    await playCards(host, 1);
    await guestPlays;
    await flow.snap("play");

    await playUntilGameEnds([host, guest], Date.now() + 240_000);
    await expect(host.getByRole("dialog", { name: "Game over" })).toBeVisible();
    await flow.snap("results");

    await expect(host.getByText(/ tribute$/)).toBeVisible({ timeout: 30_000 });
    await flow.snap("tribute");

    const until = Date.now() + 90_000;

    await Promise.all([playTributeUntilDealt(host, until), playTributeUntilDealt(guest, until)]);
    await expect(hand(host)).toHaveCount(13);
    await flow.snap("next-deal");

    await flow.finish();
  },
);
