import { expect, test } from "@playwright/test";

import { newUser, open, signUp } from "./users";

test("two signed-in users chat in a Room", async ({ page, browser }) => {
  const host = newUser("Host");
  const guest = newUser("Guest");

  await signUp(page, host);

  const guestContext = await browser.newContext();
  const guestPage = await guestContext.newPage();

  await signUp(guestPage, guest);

  await open(page, "/chat");
  await page.getByRole("button", { name: "Create Room" }).click();
  await expect(page).toHaveURL(/\/chat\/r\/[^/]+$/);

  const memberList = (p: typeof page) => p.getByRole("complementary");

  await open(guestPage, page.url());

  await expect(memberList(page).getByText(guest.name)).toBeVisible();
  await expect(memberList(guestPage).getByText(host.name)).toBeVisible();

  const fromHost = `hello from ${host.username}`;
  const fromGuest = `hi back from ${guest.username}`;

  await page.getByLabel("Message", { exact: true }).fill(fromHost);
  await page.getByRole("button", { name: "Send" }).click();

  await expect(guestPage.getByText(fromHost)).toBeVisible();

  await guestPage.getByLabel("Message", { exact: true }).fill(fromGuest);
  await guestPage.getByRole("button", { name: "Send" }).click();

  await expect(page.getByText(fromGuest)).toBeVisible();
  await expect(page.getByText(fromHost)).toBeVisible();

  await guestContext.close();
});
