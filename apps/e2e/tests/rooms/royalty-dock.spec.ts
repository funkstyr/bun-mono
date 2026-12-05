import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../a11y";
import {
  expectInBottom,
  expectNoHorizontalOverflow,
  expectOnScreen,
  expectTapTargets,
  THEMES,
} from "../phone/layout";
import { newRoomSlug } from "./guests";

// The bottom of a phone's screen a thumb reaches without moving the grip.
const THUMB_ZONE_PX = 160;

async function phone(browser: Browser, theme: (typeof THEMES)[number]): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 375, height: 740 },
    isMobile: true,
    hasTouch: true,
    colorScheme: theme,
  });

  return context.newPage();
}

// A Room on a 375px phone: a seated Player gets the strip of the three other Seats, the Table
// and their hand with Pass/Play docked at the bottom; a Spectator gets all four Seats and the
// Table, with Take a seat where the hand would be.
for (const theme of THEMES) {
  test(`a Room's Table fits a phone, seated and watching (${theme})`, async ({ browser }) => {
    test.setTimeout(90_000);

    const slug = newRoomSlug();
    const player = await phone(browser, theme);
    const spectator = await phone(browser, theme);

    await player.goto(`royalty/m/${slug}`);
    await player.getByRole("button", { name: "Take a seat" }).click();
    await player.getByRole("button", { name: "Deal the first Game" }).click();

    const hand = player.getByRole("listbox", { name: /^Your hand/ }).getByRole("option");

    await expect(hand).toHaveCount(13);

    // Seated: three Seats in the strip (yours is the dock), the whole hand, Pass/Play at the bottom.
    await expect(player.getByRole("meter")).toHaveCount(3);
    await expectOnScreen(player.getByRole("meter"), "the seated strip");
    await expectOnScreen(hand, "the seated hand");

    for (const name of ["Pass", "Play cards"]) {
      await expectInBottom(
        player.getByRole("button", { name, exact: true }),
        THUMB_ZONE_PX,
        `the seated ${name}`,
      );
    }

    await expectNoHorizontalOverflow(player, "a seated Room Table");
    await expectTapTargets(player.getByRole("region", { name: "Your seat" }), "a seated dock");
    await expectNoSeriousA11yViolations(player, "a seated Room Table");

    // Watching: every Seat in one row and the Table, Take a seat docked at the bottom.
    await spectator.goto(`royalty/m/${slug}`);

    const takeASeat = spectator.getByRole("button", { name: "Take a seat" });

    await expect(takeASeat).toBeVisible();
    await expect(spectator.getByText(/^No play yet$|Top — /)).toBeVisible();
    await expect(spectator.getByRole("meter")).toHaveCount(4);
    await expectOnScreen(spectator.getByRole("meter"), "the Spectator's strip");
    await expectInBottom(takeASeat, THUMB_ZONE_PX, "Take a seat");

    await expectNoHorizontalOverflow(spectator, "a watched Room Table");
    await expectTapTargets(spectator.locator("[data-royalty-dock]"), "the Spectator's dock");
    await expectNoSeriousA11yViolations(spectator, "a watched Room Table");

    await Promise.all([player.context().close(), spectator.context().close()]);
  });
}
