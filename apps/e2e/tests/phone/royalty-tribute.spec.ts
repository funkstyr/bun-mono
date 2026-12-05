import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../a11y";
import { finishSoloGame } from "../royalty/finish-game";
import { askOnPhone, cardsTheTargetHolds, returnFromFan } from "../royalty/solo-tribute";
import {
  expectFanStrips,
  expectNoHorizontalOverflow,
  expectTapTargets,
  testInEachTheme,
} from "./layout";

const BOT_MS = 15_000;

function handOptions(page: Page) {
  return page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option");
}

// From the results of a Game finished in `place`, Next game opens the Tribute.
async function openTribute(page: Page, place: "king" | "queen"): Promise<void> {
  await page.goto("royalty");
  await finishSoloGame(page, place);
  await page
    .getByRole("dialog", { name: "Game over" })
    .getByRole("button", { name: "Next game" })
    .click();
}

testInEachTheme("the King asks rank then suit and returns 2 from the fan", async (page) => {
  await openTribute(page, "king");

  // A banner for everyone, your hand still in the dock, the picker above it; no 52-card grid.
  await expect(
    page.getByText(/^You \(King\) ask \w+ \(Joker\) for a card — 0 of 2 received$/),
  ).toBeVisible();
  await expect(handOptions(page)).toHaveCount(13);
  await expect(page.getByRole("group", { name: "Cards to ask for" })).toBeHidden();

  const picker = page.getByRole("region", { name: "Ask for a card" });

  await expect(picker.getByText("4 asks left · 0 of 2 received")).toBeVisible();
  await expectNoHorizontalOverflow(page, "Royalty Tribute picker");
  await expectTapTargets(picker, "Royalty Tribute picker (ranks)");
  await expectNoSeriousA11yViolations(page, "Royalty Tribute picker");

  // The suits, then a sure hit: the card lands in your hand.
  const [first, second] = await cardsTheTargetHolds(page, "king");

  if (first === undefined || second === undefined) {
    throw new Error("the Joker holds no cards");
  }

  await picker.getByRole("button", { name: first.slice(0, -1), exact: true }).click();
  await expectTapTargets(picker, "Royalty Tribute picker (suits)");
  await page.getByRole("button", { name: `Ask for ${first}`, exact: true }).click();

  await expect(page.getByText(new RegExp(`^Hit: \\w+ hands over ${first}$`))).toBeVisible();
  await expect(handOptions(page)).toHaveCount(14);
  await expectFanStrips(page.getByRole("listbox", { name: /^Your hand/ }), "the King's 14 cards");

  await askOnPhone(page, second);

  // Returns: picked from the fan.
  await expect(page.getByText(/^You \(King\) return 2 cards to \w+ \(Joker\)$/)).toBeVisible();
  await expectNoHorizontalOverflow(page, "Royalty Tribute return");

  // 15 cards don't fit one row of 24px strips at 375px: the fan takes two.
  const returns = page.getByRole("listbox", { name: /^Cards to return/ });

  await expect(returns.getByRole("option")).toHaveCount(15);
  await expectFanStrips(returns, "the King's 15 cards");
  await expectNoSeriousA11yViolations(page, "Royalty Tribute return");
  await returnFromFan(page, 2);

  // The Queen's tribute runs between bots; then the next Game is dealt.
  await expect(page.getByText(/ tribute$/)).toBeHidden({ timeout: BOT_MS });
  await expect(handOptions(page)).toHaveCount(13);
});

testInEachTheme("the Queen returns 1 from the fan after a bot King's ask", async (page) => {
  await openTribute(page, "queen");

  // The bot King asks first: shown through the banner.
  await expect(
    page.getByText(/^You \(Queen\) ask \w+ \(3rd\) for a card — 0 of 1 received$/),
  ).toBeVisible({
    timeout: BOT_MS,
  });

  const picker = page.getByRole("region", { name: "Ask for a card" });

  await expect(picker.getByText("2 asks left · 0 of 1 received")).toBeVisible();

  const [card] = await cardsTheTargetHolds(page, "queen");

  if (card === undefined) {
    throw new Error("the 3rd holds no cards");
  }

  await askOnPhone(page, card);

  await expect(page.getByText(/^You \(Queen\) return a card to \w+ \(3rd\)$/)).toBeVisible();
  await returnFromFan(page, 1);

  await expect(page.getByText(/ tribute$/)).toBeHidden({ timeout: BOT_MS });
  await expect(handOptions(page)).toHaveCount(13);
});
