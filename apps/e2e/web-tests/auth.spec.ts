import { expect, test } from "@playwright/test";

import { accountMenu, newUser, signIn, signUp } from "./users";

test("signs up, signs out, and signs back in", async ({ page }) => {
  const user = newUser("Ada");

  await signUp(page, user);
  await expect(page.getByText(`Welcome back, ${user.name}`)).toBeVisible();

  await accountMenu(page, user).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();

  await expect(page.getByRole("link", { name: "Sign In" })).toBeVisible();
  await expect(accountMenu(page, user)).toHaveCount(0);

  await signIn(page, user.email, user.password);
  await expect(page.getByText(`Welcome back, ${user.name}`)).toBeVisible();
  await expect(accountMenu(page, user)).toBeVisible();
});
