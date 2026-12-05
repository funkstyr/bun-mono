import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { recordViewTransitions, viewTransitions } from "../motion/view-transitions";
import { finishSoloGame } from "../royalty/finish-game";
import { askOnPhone, cardsTheTargetHolds } from "../royalty/solo-tribute";

async function openTribute(page: Page): Promise<string> {
  await page.goto("royalty");
  await finishSoloGame(page, "king");
  await page
    .getByRole("dialog", { name: "Game over" })
    .getByRole("button", { name: "Next game" })
    .click();

  const [card] = await cardsTheTargetHolds(page, "king");

  if (card === undefined) {
    throw new Error("the Joker holds no cards");
  }

  return card;
}

// The card groups of a Tribute hit's transitions.
async function hitGroups(page: Page) {
  return (await viewTransitions(page))
    .filter((t) => t.types.includes("royalty-tribute-hit"))
    .flatMap((t) => t.animations)
    .filter((a) => a.pseudo.startsWith("::view-transition-group(card-"));
}

test.describe("with motion", () => {
  test.use({ reducedMotion: "no-preference" });

  test("a hit flies the card from the Joker's Seat into your fan, by transform alone", async ({
    page,
  }) => {
    await recordViewTransitions(page);

    const card = await openTribute(page);

    await askOnPhone(page, card);
    await expect(page.getByText(`Hit: `, { exact: false })).toBeVisible();

    await expect
      .poll(async () => hitGroups(page))
      .toEqual([expect.objectContaining({ ms: 320, properties: ["transform"] })]);
  });
});

test("under reduced motion a hit lands without a transition", async ({ page }) => {
  await recordViewTransitions(page);

  const card = await openTribute(page);

  await askOnPhone(page, card);
  await expect(page.getByText(`Hit: `, { exact: false })).toBeVisible();
  expect(await viewTransitions(page)).toEqual([]);
});
