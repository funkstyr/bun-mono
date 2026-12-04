import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../a11y";
import { expectNoHorizontalOverflow, expectTapTargets, THEMES } from "../phone/layout";
import { guests, newRoomSlug } from "./guests";

async function closeTheRoom(host: Page): Promise<void> {
  await host.getByRole("button", { name: "Close Room" }).click();
  await host.getByRole("alertdialog").getByRole("button", { name: "Close it" }).click();
}

function summaryOf(page: Page) {
  return page.getByRole("dialog", { name: "Session summary" });
}

// The host founds a Room and a guest joins it; the host then closes it.
async function closedRoom(host: Page, guest: Page): Promise<string> {
  const slug = newRoomSlug();

  await host.goto(`royalty/m/${slug}`);
  await expect(host.getByRole("button", { name: "Close Room" })).toBeVisible();
  await guest.goto(`royalty/m/${slug}`);
  await expect(guest.getByRole("button", { name: "Take a seat" })).toBeVisible();

  await closeTheRoom(host);

  await expect(summaryOf(host)).toBeVisible();
  await expect(summaryOf(guest)).toBeVisible();

  return slug;
}

test("the host plays again in a new Room and the guest follows them and takes a Seat", async ({
  browser,
}) => {
  const [host, guest, latecomer] = await guests(browser, 3);

  if (host === undefined || guest === undefined || latecomer === undefined) {
    throw new Error("no guests");
  }

  const slug = await closedRoom(host, guest);

  // Only the host can play again.
  await expect(summaryOf(guest).getByRole("button", { name: "Play again" })).toHaveCount(0);

  await summaryOf(host).getByRole("button", { name: "Play again" }).click();

  // The host lands in the new Room, which they host.
  await expect(host).not.toHaveURL(new RegExp(`${slug}$`));
  await expect(host.getByRole("button", { name: "Close Room" })).toBeVisible();

  const next = new URL(host.url()).pathname;

  // The guest still on the summary is told, and follows.
  await summaryOf(guest).getByRole("button", { name: "Join the next game" }).click();
  await expect(guest).toHaveURL(new RegExp(`${next}$`));
  await expect(guest.getByRole("button", { name: "Close Room" })).toHaveCount(0);

  await guest.getByRole("button", { name: "Take a seat" }).click();
  await expect(guest.getByRole("button", { name: "Leave seat" })).toBeVisible();

  // Someone opening the closed Room afterwards still learns the next Room.
  await latecomer.goto(`royalty/m/${slug}`);
  await summaryOf(latecomer).getByRole("button", { name: "Join the next game" }).click();
  await expect(latecomer).toHaveURL(new RegExp(`${next}$`));

  await Promise.all([host, guest, latecomer].map((page) => page.context().close()));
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
  test(`Play again and Join the next game fit a phone (${theme})`, async ({ browser }) => {
    const host = await phone(browser, theme);
    const guest = await phone(browser, theme);

    await closedRoom(host, guest);

    const playAgain = summaryOf(host).getByRole("button", { name: "Play again" });

    await expectNoHorizontalOverflow(host, "session summary with Play again");
    await expectTapTargets(summaryOf(host), "session summary with Play again");
    await expectNoSeriousA11yViolations(host, "session summary with Play again");

    await playAgain.click();
    await expect(host.getByRole("button", { name: "Close Room" })).toBeVisible();

    const join = summaryOf(guest).getByRole("button", { name: "Join the next game" });

    await expect(join).toBeVisible();
    await expectNoHorizontalOverflow(guest, "session summary with Join the next game");
    await expectTapTargets(summaryOf(guest), "session summary with Join the next game");
    await expectNoSeriousA11yViolations(guest, "session summary with Join the next game");

    await join.click();
    await expect(guest.getByRole("button", { name: "Take a seat" })).toBeVisible();

    await Promise.all([host.context().close(), guest.context().close()]);
  });
}
