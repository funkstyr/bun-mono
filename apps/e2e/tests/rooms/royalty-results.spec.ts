import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../a11y";
import { expectTapTargets, THEMES } from "../phone/layout";
import { guests, newRoomSlug, playUntilGameEnds } from "./guests";

function results(page: Page) {
  return page.getByRole("dialog", { name: "Game over" });
}

async function seatAndDeal(host: Page, slug: string): Promise<void> {
  await host.goto(`royalty/m/${slug}`);
  await host.getByRole("button", { name: "Take a seat" }).click();
  await host.getByRole("button", { name: "Deal the first Game" }).click();
}

test("a Room's results count down to the next deal, which closes them; a Spectator sees them too", async ({
  browser,
}) => {
  test.setTimeout(180_000);

  const slug = newRoomSlug();
  const [host, spectator] = await guests(browser, 2);

  if (host === undefined || spectator === undefined) {
    throw new Error("no guests");
  }

  await seatAndDeal(host, slug);
  await spectator.goto(`royalty/m/${slug}`);
  await playUntilGameEnds([host], Date.now() + 150_000);

  // The Player: their own row, and the countdown to the deal.
  const countdown = results(host).getByRole("progressbar", { name: "Next Game starting…" });

  await expect(results(host).locator('[aria-current="true"]')).toContainText("You");
  await expect(countdown).toBeVisible();

  // The Room waits about 6s before the deal, so the countdown has barely begun.
  expect(Number(await countdown.getAttribute("aria-valuenow"))).toBeLessThan(50);

  // The Spectator: every place, no row of theirs, no confetti.
  await expect(results(spectator).getByRole("listitem")).toHaveCount(4);
  await expect(results(spectator).locator("[aria-current]")).toHaveCount(0);
  await expect(spectator.getByTestId("king-confetti")).toHaveCount(0);

  // The deal (the next Game's Tribute) closes them by itself.
  await expect(host.getByText(/ tribute$/)).toBeVisible({ timeout: 30_000 });
  await expect(results(host)).toBeHidden();
  await expect(results(spectator)).toBeHidden();
});

test("a Player closes the results early", async ({ browser }) => {
  test.setTimeout(180_000);

  const [host] = await guests(browser, 1);

  if (host === undefined) {
    throw new Error("no guest");
  }

  await seatAndDeal(host, newRoomSlug());
  await playUntilGameEnds([host], Date.now() + 150_000);

  await results(host).getByRole("button", { name: "Close" }).click();
  await expect(results(host)).toBeHidden();
  await expect(host.getByText(/ tribute$/)).toBeVisible({ timeout: 30_000 });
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
  test(`a Room's results fit a phone (${theme})`, async ({ browser }) => {
    test.setTimeout(180_000);

    const host = await phone(browser, theme);

    await seatAndDeal(host, newRoomSlug());
    await playUntilGameEnds([host], Date.now() + 150_000);

    await expectTapTargets(results(host), "Room results sheet");
    await expectNoSeriousA11yViolations(host, "Room results sheet");

    await host.context().close();
  });
}
