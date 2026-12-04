import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../tests/a11y";
import { newUser, open, signUp } from "./users";

const summaryOf = (page: Page) => page.getByRole("dialog", { name: "Session summary" });

test("a signed-in host plays again; a Member and a Spectator follow them", async ({
  page,
  browser,
}) => {
  const host = newUser("Host");
  const member = newUser("Member");

  await signUp(page, host);

  const memberPage = await (await browser.newContext()).newPage();
  const spectatorPage = await (await browser.newContext()).newPage();

  await signUp(memberPage, member);

  await open(page, "/royalty/m");
  await page.getByRole("button", { name: "Open a Room" }).click();
  await expect(page).toHaveURL(/\/royalty\/m\/[^/]+$/);

  const closed = page.url();

  await open(memberPage, closed);
  await open(spectatorPage, closed);
  await expect(spectatorPage.getByText("Sign in to chat.")).toBeVisible();

  await page.getByRole("button", { name: "Close Room" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Close it" }).click();

  for (const viewer of [memberPage, spectatorPage]) {
    await expect(summaryOf(viewer)).toBeVisible();
    await expect(summaryOf(viewer).getByRole("button", { name: "Play again" })).toHaveCount(0);
  }

  await summaryOf(page).getByRole("button", { name: "Play again" }).click();

  // The host lands in a new Room on the Bun server, which they host.
  await expect(page).not.toHaveURL(closed);
  await expect(page.getByRole("button", { name: "Close Room" })).toBeVisible();

  const next = page.url();

  // The Member follows and takes a Seat; the Spectator follows as a Spectator.
  await summaryOf(memberPage).getByRole("button", { name: "Join the next game" }).click();
  await expect(memberPage).toHaveURL(next);
  await memberPage.getByRole("button", { name: "Take a seat" }).click();
  await expect(memberPage.getByRole("button", { name: "Leave seat" })).toBeVisible();

  await expectNoSeriousA11yViolations(spectatorPage, "closed Royalty Room with the next game");
  await summaryOf(spectatorPage).getByRole("button", { name: "Join the next game" }).click();
  await expect(spectatorPage).toHaveURL(next);
  await expect(spectatorPage.getByText("Sign in to chat.")).toBeVisible();

  await Promise.all([memberPage.context().close(), spectatorPage.context().close()]);
});
