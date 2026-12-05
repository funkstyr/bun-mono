import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../a11y";
import { expectNoHorizontalOverflow, expectTapTargets, THEMES } from "../phone/layout";
import { guests, newRoomSlug, playUntilGameEnds } from "./guests";

async function closeTheRoom(host: Page): Promise<void> {
  await host.getByRole("button", { name: "Close Room" }).click();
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
  await expect(host.getByRole("button", { name: "Close Room" })).toBeVisible();

  await guest.goto(`royalty/m/${slug}`);
  await expect(guest.getByRole("button", { name: "Take a seat" })).toBeVisible();
  await expect(guest.getByRole("button", { name: "Close Room" })).toHaveCount(0);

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
    await expect(host.getByRole("button", { name: "Close Room" })).toBeVisible();
    await guest.goto(`royalty/m/${slug}`);
    await host.getByRole("button", { name: "Take a seat" }).click();
    await host.getByRole("button", { name: "Deal the first Game" }).click();
    await expect(host.getByRole("listbox", { name: /^Your hand/ })).toBeVisible();

    await expectNoHorizontalOverflow(host, "Royalty Room header with Close Room");
    await expectTapTargets(
      host.getByRole("button", { name: "Close Room" }).locator(".."),
      "Royalty Room header",
    );

    await host.getByRole("button", { name: "Close Room" }).click();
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
