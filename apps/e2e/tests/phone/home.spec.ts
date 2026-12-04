import { expect } from "@playwright/test";

import { expectNoHorizontalOverflow, testInEachTheme } from "./layout";

const OPEN_LINKS = ["Open Tic-Tac-Toe", "Open Royalty", "Open Workout Timer", "Open Idle RPG"];

testInEachTheme("the home page's Open links are full-size tap targets", async (page) => {
  await page.goto("");

  for (const name of OPEN_LINKS) {
    const box = await page.getByRole("link", { name }).boundingBox();

    expect(box?.height, name).toBeGreaterThanOrEqual(44);
  }

  await expectNoHorizontalOverflow(page, "home");
});
