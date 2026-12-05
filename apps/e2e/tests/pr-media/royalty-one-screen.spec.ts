import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { openGameActions } from "../game-actions";
import { newRoomSlug } from "../rooms/guests";
import { recordFlow } from "./media";

function hand(page: Page) {
  return page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option");
}

// Scrolls as far down as the page goes: a one-screen Table doesn't move.
async function scrollToBottom(page: Page): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, document.scrollingElement?.scrollHeight ?? 0));
}

test(
  "Royalty's phone Table is one screen, solo and in a Room",
  { tag: "@pr-media" },
  async ({ browser }, testInfo) => {
    test.setTimeout(90_000);

    const flow = await recordFlow(browser, testInfo, "royalty-one-screen");
    const { page } = flow;

    // Solo: scrolled to the bottom, then the Game actions (Play with friends online).
    await page.goto("royalty");
    await expect(hand(page)).toHaveCount(13);
    await scrollToBottom(page);
    await flow.snap("solo-scrolled-down");

    await openGameActions(page);
    await flow.snap("solo-game-actions");
    await page.keyboard.press("Escape");

    // A seated Room, scrolled to the bottom.
    await page.goto(`royalty/m/${newRoomSlug()}`);
    await page.getByRole("button", { name: "Take a seat" }).click();
    await page.getByRole("button", { name: "Deal the first Game" }).click();
    await expect(hand(page)).toHaveCount(13);
    await scrollToBottom(page);
    await flow.snap("room-scrolled-down");

    await flow.finish();
  },
);
