import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../tests/a11y";
import { newUser, open, signUp } from "./users";

// The host opens a Royalty Room on the Bun server and lands on its Table.
async function openRoyaltyRoom(page: Page): Promise<void> {
  await open(page, "/royalty/m");
  await page.getByRole("button", { name: "Open a Room" }).click();
  await expect(page).toHaveURL(/\/royalty\/m\/[^/]+$/);
}

const chatOf = (page: Page) => page.getByRole("region", { name: "Room chat" });

test("two signed-in Players chat beside the Royalty Table", async ({ page, browser }) => {
  const host = newUser("Host");
  const guest = newUser("Guest");

  await signUp(page, host);

  const guestContext = await browser.newContext();
  const guestPage = await guestContext.newPage();

  await signUp(guestPage, guest);
  await openRoyaltyRoom(page);
  await open(guestPage, page.url());

  await expect(chatOf(page)).toBeVisible();
  await expect(chatOf(guestPage)).toBeVisible();
  await expect(page.getByText(/Play log/)).toBeVisible();

  const fromHost = `good luck from ${host.username}`;
  const fromGuest = `gg from ${guest.username}`;

  await chatOf(page).getByLabel("Message", { exact: true }).fill(fromHost);
  await chatOf(page).getByRole("button", { name: "Send" }).click();

  await expect(chatOf(guestPage).getByText(fromHost)).toBeVisible();

  await chatOf(guestPage).getByLabel("Message", { exact: true }).fill(fromGuest);

  await expect(chatOf(page).getByText(`${guest.name} is typing…`)).toBeVisible();

  await chatOf(guestPage).getByRole("button", { name: "Send" }).click();

  await expect(chatOf(page).getByText(fromGuest)).toBeVisible();

  // Each message names its sender.
  await expect(chatOf(page).getByRole("listitem").filter({ hasText: fromGuest })).toContainText(
    guest.name,
  );

  // The Game still takes its own intents over the same socket.
  await page.getByRole("button", { name: "Deal the first Game" }).click();
  await expect(page.getByText("Game 1")).toBeVisible();

  await expectNoSeriousA11yViolations(page, "royalty room with chat");

  await guestContext.close();
});
