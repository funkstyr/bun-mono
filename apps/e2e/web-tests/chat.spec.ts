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

test("messages name their senders, and follow a Member who renames themselves", async ({
  page,
  browser,
}) => {
  const host = newUser("Host");
  const guest = newUser("Guest");

  await signUp(page, host);

  const guestContext = await browser.newContext();
  const guestPage = await guestContext.newPage();

  await signUp(guestPage, guest);

  await open(page, "/chat");
  await page.getByRole("button", { name: "Create Room" }).click();
  await expect(page).toHaveURL(/\/chat\/r\/[^/]+$/);

  const roomUrl = page.url();

  await open(guestPage, roomUrl);

  const messages = page.getByRole("list", { name: "Messages" });
  const fromGuest = `hello from ${guest.username}`;

  await guestPage.getByLabel("Message", { exact: true }).fill(fromGuest);
  await guestPage.getByRole("button", { name: "Send" }).click();

  const guestLine = messages.getByRole("listitem").filter({ hasText: fromGuest });

  await expect(guestLine).toContainText(guest.name);

  // The guest renames themselves away from the Room, then comes back.
  const renamed = `${guest.name} Renamed`;

  await open(guestPage, "/account");
  await guestPage.getByLabel("Name", { exact: true }).fill(renamed);
  await guestPage.getByRole("button", { name: "Save profile" }).click();
  await expect(
    guestPage.getByRole("region", { name: "Notifications" }).getByText("Profile updated"),
  ).toBeVisible();

  await open(guestPage, roomUrl);

  // The host's page never reloads: the rename arrives over the socket.
  await expect(guestLine).toContainText(renamed);

  await guestContext.close();
});

test("a rename made while the Room is open reaches everyone in it live", async ({
  page,
  browser,
}) => {
  const host = newUser("Host");
  const guest = newUser("Guest");

  await signUp(page, host);

  const guestContext = await browser.newContext();
  const guestPage = await guestContext.newPage();

  await signUp(guestPage, guest);

  await open(page, "/chat");
  await page.getByRole("button", { name: "Create Room" }).click();
  await expect(page).toHaveURL(/\/chat\/r\/[^/]+$/);

  await open(guestPage, page.url());

  const memberList = page.getByRole("complementary");
  const messages = page.getByRole("list", { name: "Messages" });
  const fromGuest = `hello from ${guest.username}`;

  await guestPage.getByLabel("Message", { exact: true }).fill(fromGuest);
  await guestPage.getByRole("button", { name: "Send" }).click();

  const guestLine = messages.getByRole("listitem").filter({ hasText: fromGuest });

  await expect(guestLine).toContainText(guest.name);
  await expect(memberList.getByText(guest.name)).toBeVisible();

  // The guest renames in a second tab; their Room tab stays connected.
  const renamed = `${guest.name} Live`;
  const accountTab = await guestContext.newPage();

  await open(accountTab, "/account");
  await accountTab.getByLabel("Name", { exact: true }).fill(renamed);
  await accountTab.getByRole("button", { name: "Save profile" }).click();
  await expect(
    accountTab.getByRole("region", { name: "Notifications" }).getByText("Profile updated"),
  ).toBeVisible();

  // Neither page reloads or reconnects: the rename arrives over the socket.
  await expect(memberList.getByText(renamed)).toBeVisible();
  await expect(guestLine).toContainText(renamed);
  await expect(guestPage.getByRole("complementary").getByText(renamed)).toBeVisible();

  await guestContext.close();
});
