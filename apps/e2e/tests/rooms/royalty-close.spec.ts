import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../a11y";
import {
  allGameActions,
  chooseGameAction,
  expectGameAction,
  openGameActions,
} from "../game-actions";
import { expectNoHorizontalOverflow, expectTapTargets, THEMES } from "../phone/layout";
import { guests, newRoomSlug, playUntilGameEnds } from "./guests";

async function closeTheRoom(host: Page): Promise<void> {
  await chooseGameAction(host, "Close Room");
  await host.getByRole("alertdialog").getByRole("button", { name: "Close it" }).click();
}

function summaryOf(page: Page) {
  return page.getByRole("dialog", { name: "Session summary" });
}

test("the host closes the Room after a Game and every guest sees their own session summary", async ({
  browser,
}) => {
  test.setTimeout(180_000);

  const slug = newRoomSlug();
  const [host, guest] = await guests(browser, 2);

  if (host === undefined || guest === undefined) {
    throw new Error("no guests");
  }

  // The first guest in founds the Room: they are its host.
  await host.goto(`royalty/m/${slug}`);
  await expectGameAction(host, "Close Room");

  await guest.goto(`royalty/m/${slug}`);
  await expect(guest.getByRole("button", { name: "Take a seat" })).toBeVisible();
  await expectGameAction(guest, "Close Room", false);

  await host.getByRole("button", { name: "Take a seat" }).click();
  await host.getByRole("button", { name: "Deal the first Game" }).click();
  await playUntilGameEnds([host], Date.now() + 150_000);

  await closeTheRoom(host);

  await expect(summaryOf(host)).toContainText("Games played1");
  await expect(summaryOf(guest)).toContainText("Games played0");
  await expect(guest.getByText("The host closed this Room.")).toBeVisible();
});

async function phone(browser: Browser, theme: (typeof THEMES)[number]): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    colorScheme: theme,
  });

  return context.newPage();
}

for (const theme of THEMES) {
  test(`Close Room and the session summary fit a phone (${theme})`, async ({ browser }) => {
    const slug = newRoomSlug();
    const host = await phone(browser, theme);
    const guest = await phone(browser, theme);

    await host.goto(`royalty/m/${slug}`);
    await expectGameAction(host, "Close Room");
    await guest.goto(`royalty/m/${slug}`);
    await host.getByRole("button", { name: "Take a seat" }).click();
    await host.getByRole("button", { name: "Deal the first Game" }).click();
    await expect(host.getByRole("listbox", { name: /^Your hand/ })).toBeVisible();

    // One header bar: the site header steps aside for the Room's, and the Table starts at least
    // 120px higher than under both headers (its first Seat was 290px down).
    await expect(host.locator("[data-site-header]")).toBeHidden();
    expect((await host.getByRole("meter").first().boundingBox())?.y).toBeLessThanOrEqual(290 - 120);
    await expectNoHorizontalOverflow(host, "Royalty Room header");
    await expectTapTargets(host.locator("[data-game-header]"), "Royalty Room header");

    const menu = await openGameActions(host);

    await expect(allGameActions(menu)).toHaveText(["Rules", "Close Room", "Leave seat"]);
    await expectTapTargets(menu, "Royalty Room Game actions");
    await expectNoSeriousA11yViolations(host, "Royalty Room Game actions");
    await host.keyboard.press("Escape");

    await chooseGameAction(host, "Close Room");
    // Scanned before its fade-in starts, the dialog reads as near-invisible text.
    await expect(host.getByRole("alertdialog")).toHaveCSS("opacity", "1");
    await expectNoSeriousA11yViolations(host, "Close Room confirmation");
    await host.getByRole("alertdialog").getByRole("button", { name: "Close it" }).click();

    for (const page of [host, guest]) {
      await expect(summaryOf(page)).toBeVisible();
      await expectNoHorizontalOverflow(page, "Royalty Room session summary");
      await expectNoSeriousA11yViolations(page, "Royalty Room session summary");
    }

    await Promise.all([host.context().close(), guest.context().close()]);
  });
}
