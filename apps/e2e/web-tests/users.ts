import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

export type TestUser = {
  name: string;
  username: string;
  email: string;
  password: string;
};

// Unique per call, so specs can run in parallel and re-run against one database.
export function newUser(label: string): TestUser {
  const id = randomUUID().replaceAll("-", "").slice(0, 12);

  return {
    name: `${label} ${id}`,
    username: `${label.toLowerCase()}_${id}`,
    email: `${label.toLowerCase()}-${id}@e2e.test`,
    password: `pw-${id}-secret`,
  };
}

// SSR paints controls before React hydrates them, and a click or fill that
// lands first is lost. The root's effect exposes `window.uiAgent` in dev
// builds (the stack runs `vite dev`), and root effects run last, so its
// presence means the page is hydrated.
export async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => "uiAgent" in window);
}

export function accountMenu(page: Page, user: Pick<TestUser, "name">) {
  return page.getByRole("button", { name: `Account menu for ${user.name}` });
}

export async function signUp(page: Page, user: TestUser): Promise<void> {
  await open(page, "/login");
  await page.getByRole("button", { name: "Need an account? Sign Up" }).click();

  await page.getByLabel("Name", { exact: true }).fill(user.name);
  await page.getByLabel("Username", { exact: true }).fill(user.username);
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign Up" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(accountMenu(page, user)).toBeVisible();
}

export async function signIn(page: Page, identifier: string, password: string): Promise<void> {
  await open(page, "/login");

  await page.getByLabel("Email or username", { exact: true }).fill(identifier);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
}
