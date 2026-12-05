import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { e2ePorts } from "../../ports";
import { chooseGameAction } from "../game-actions";
import { newRoomSlug } from "../rooms/guests";
import { finishSoloGame } from "../royalty/finish-game";
import { askOnPhone, cardsTheTargetHolds } from "../royalty/solo-tribute";
import { expectNoVerticalScroll, testInEachTheme } from "./layout";

// Online play needs a Room backend, so these run against the static build pointed at the
// rooms-worker (the `rooms` site), where the solo page offers Play with friends online.
test.use({ baseURL: `http://localhost:${e2ePorts.roomsSite}/projects/` });

const PLAY_ONLINE = "Play with friends online";

const PHONES = [
  { width: 375, height: 740 },
  { width: 390, height: 844 },
] as const;

function hand(page: Page) {
  return page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option");
}

// Below 640px of game area the Royalty Table is exactly one screen, solo and in a Room, so
// nothing scrolls the strip under the header: Play with friends online is in the Game actions.
for (const viewport of PHONES) {
  const size = `${viewport.width}x${viewport.height}`;

  testInEachTheme(`a solo Table is one ${size} screen, online play in ⋯`, async (page) => {
    await page.setViewportSize(viewport);
    await page.goto("royalty");
    await expect(hand(page)).toHaveCount(13);

    await expect(page.getByRole("link", { name: PLAY_ONLINE })).toBeHidden();
    await expectNoVerticalScroll(page, `${size} solo Table`);

    await chooseGameAction(page, PLAY_ONLINE);
    await expect(page).toHaveURL(/\/royalty\/m$/);
    await expect(page.getByRole("button", { name: "Quick match" })).toBeVisible();
  });

  testInEachTheme(`a solo Tribute is one ${size} screen`, async (page) => {
    await page.setViewportSize(viewport);
    await page.goto("royalty");
    await finishSoloGame(page, "king");
    await page
      .getByRole("dialog", { name: "Game over" })
      .getByRole("button", { name: "Next game" })
      .click();

    // The King asks (rank, then suit) twice, then returns 15 cards' worth of fan: the tallest dock.
    await expect(page.getByRole("region", { name: "Ask for a card" })).toBeVisible();
    await expectNoVerticalScroll(page, `${size} Tribute ask`);

    const [first, second] = await cardsTheTargetHolds(page, "king");

    if (first === undefined || second === undefined) {
      throw new Error("the Joker holds no cards");
    }

    await askOnPhone(page, first);
    await askOnPhone(page, second);
    await expect(
      page.getByRole("listbox", { name: /^Cards to return/ }).getByRole("option"),
    ).toHaveCount(15);
    await expectNoVerticalScroll(page, `${size} Tribute return`);
  });

  testInEachTheme(`a seated Room's Table is one ${size} screen`, async (page) => {
    await page.setViewportSize(viewport);
    await page.goto(`royalty/m/${newRoomSlug()}`);
    await page.getByRole("button", { name: "Take a seat" }).click();
    await page.getByRole("button", { name: "Deal the first Game" }).click();
    await expect(hand(page)).toHaveCount(13);

    await expectNoVerticalScroll(page, `${size} seated Room`);
  });
}

// Wider than a phone the Table isn't one screen, so the link stays under it.
test("at 1024px Play with friends online stays under the Table", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("royalty");
  await expect(hand(page)).toHaveCount(13);

  const link = page.getByRole("link", { name: PLAY_ONLINE });

  await expect(link).toBeVisible();

  const [table, under] = await Promise.all([
    page.locator("[data-royalty-table]").boundingBox(),
    link.boundingBox(),
  ]);

  expect(under?.y ?? 0).toBeGreaterThan((table?.y ?? 0) + (table?.height ?? 0));
});
