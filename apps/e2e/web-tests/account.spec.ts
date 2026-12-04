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

  // A full page load would drop this marker.
  await page.evaluate(() => Object.assign(window, { beforeSave: true }));
  await page.getByRole("button", { name: "Save profile" }).click();

  await expect(toasts.getByText("Profile updated")).toBeVisible();

  // The header's session is refreshed in place: no reload, no navigation.
  await expect(accountMenu(page, renamed)).toBeVisible();
  await expect(accountMenu(page, renamed)).toHaveText(renamed.name);
  await expect(page).toHaveURL(/\/account$/);
  expect(await page.evaluate(() => "beforeSave" in window)).toBe(true);

  // The refetch re-renders the form; it keeps the saved name, not the stale one.
  await expect(profile).toHaveValue(renamed.name);
  await expect(page.getByRole("button", { name: "Save profile" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );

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

  // Changing the password signs every other device out, but not this one.
  const laterDevice = await browser.newContext();
  const laterPage = await laterDevice.newPage();

  await signIn(laterPage, user.username, user.password);

  const newPassword = `${user.password}-changed`;

  const currentPassword = page.getByLabel("Current password", { exact: true });

  await currentPassword.fill(user.password);
  await page.getByLabel("New password", { exact: true }).fill(newPassword);
  await page.getByLabel("Confirm password", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Update password" }).click();

  // A refused change keeps what was typed; an accepted one resets the form.
  await expect(currentPassword).toHaveValue("");
  await expect(
    toasts.getByText("Password updated. Other devices have been signed out."),
  ).toBeVisible();

  await laterPage.goto("/account");
  await expect(laterPage).toHaveURL(/\/login$/);
  await laterDevice.close();

  // Still signed in here: a fresh load reaches the protected page.
  await open(page, "/account");
  await expect(page.getByRole("heading", { name: "Account" })).toBeVisible();
  await expect(page.getByText("Current", { exact: true })).toBeVisible();

  await accountMenu(page, renamed).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(accountMenu(page, renamed)).toHaveCount(0);

  await signIn(page, user.username, newPassword);
  await expect(page.getByText(`Welcome back, ${renamed.name}`)).toBeVisible();
});

test("a taken username leaves the header's display name unchanged", async ({ page, browser }) => {
  const user = newUser("Dora");
  const other = newUser("Ezra");

  const otherDevice = await browser.newContext();

  await signUp(await otherDevice.newPage(), other);
  await otherDevice.close();

  await signUp(page, user);
  await open(page, "/account");

  await page.getByLabel("Name", { exact: true }).fill(`${user.name} Renamed`);
  await page.getByLabel("Username", { exact: true }).fill(other.username);
  await page.getByRole("button", { name: "Save profile" }).click();

  await expect(page.getByText("That username is already taken")).toBeVisible();
  await expect(accountMenu(page, user)).toBeVisible();
  await expect(accountMenu(page, user)).toHaveText(user.name);
});
