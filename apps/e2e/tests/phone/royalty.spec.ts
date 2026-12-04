import { expect } from "@playwright/test";

import { expectNoHorizontalOverflow, expectTapTargets, testInEachTheme } from "./layout";

testInEachTheme("Royalty's four-Seat table fits a phone with full-size controls", async (page) => {
  await page.goto("royalty");

  const header = page
    .locator("header")
    .filter({ has: page.getByRole("heading", { name: "Royalty" }) });

  const yourSeat = page.getByRole("region", { name: "Your seat" });

  await expect(
    page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option"),
  ).not.toHaveCount(0);

  // The Game count stays beside the title instead of wrapping under the header buttons.
  const title = await page.getByRole("heading", { name: "Royalty" }).boundingBox();
  const gameCount = await header.getByText(/^Game \d+$/).boundingBox();

  expect(gameCount?.y).toBeLessThan((title?.y ?? 0) + (title?.height ?? 0));

  await expectNoHorizontalOverflow(page, "Royalty table");
  await expectTapTargets(header, "Royalty header");
  await expectTapTargets(yourSeat, "Your seat");
});
