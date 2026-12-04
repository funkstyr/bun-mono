import { expect, test } from "@playwright/test";

import { accountMenu, newUser, open, signIn, signUp } from "./users";

test("changes the display name and password, and revokes another session", async ({
  page,
  browser,
}) => {
  const user = newUser("Cleo");

  await signUp(page, user);

  const toasts = page.getByRole("region", { name: "Notifications" });

  // A second device: its own browser context, so its own session cookie.
  const otherDevice = await browser.newContext();
  const otherPage = await otherDevice.newPage();

  await signIn(otherPage, user.email, user.password);

  await open(page, "/account");
  await expect(page.getByRole("heading", { name: "Account" })).toBeVisible();

  const renamed = { name: `${user.name} Renamed` };
  const profile = page.getByLabel("Name", { exact: true });

  await profile.fill(renamed.name);
  await page.getByRole("button", { name: "Save profile" }).click();

  await expect(toasts.getByText("Profile updated")).toBeVisible();

  // The header's session isn't refetched in place; a fresh load shows the new name.
  await open(page, "/account");
  await expect(accountMenu(page, renamed)).toBeVisible();
  await expect(profile).toHaveValue(renamed.name);

  const revoke = page.getByRole("button", { name: /^Revoke / });

  await expect(page.getByText("Current", { exact: true })).toBeVisible();
  await expect(revoke).toHaveCount(1);

  await revoke.click();

  await expect(toasts.getByText("Session revoked")).toBeVisible();
  await expect(revoke).toHaveCount(0);

  await otherPage.goto("/account");
  await expect(otherPage).toHaveURL(/\/login$/);
  await otherDevice.close();

  const newPassword = `${user.password}-changed`;

  const currentPassword = page.getByLabel("Current password", { exact: true });

  await currentPassword.fill(user.password);
  await page.getByLabel("New password", { exact: true }).fill(newPassword);
  await page.getByLabel("Confirm password", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Update password" }).click();

  // A refused change keeps what was typed; an accepted one resets the form.
  await expect(currentPassword).toHaveValue("");

  const laterDevice = await browser.newContext();
  const laterPage = await laterDevice.newPage();

  await signIn(laterPage, user.username, newPassword);
  await expect(laterPage.getByText(`Welcome back, ${renamed.name}`)).toBeVisible();
  await laterDevice.close();
});
