import { expect } from "@playwright/test";

import { expectNoHorizontalOverflow, expectTapTargets, testInEachTheme } from "./layout";

testInEachTheme(
  "tic-tac-toe's settings and board fit a phone with full-size controls",
  async (page) => {
    await page.goto("tic-tac-toe");

    await expect(page.getByLabel(/^Cell \d+, empty$/)).toHaveCount(9);

    await page
      .getByLabel(/^Cell \d+, empty$/)
      .first()
      .click();

    await expectNoHorizontalOverflow(page, "tic-tac-toe");
    await expectTapTargets(page.getByRole("main"), "tic-tac-toe");
  },
);
