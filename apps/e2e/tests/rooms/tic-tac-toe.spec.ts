import { expect, test } from "@playwright/test";

import { newRoomSlug } from "./guests";

test("two guests play an online tic-tac-toe game to a result", async ({ browser }) => {
  const slug = newRoomSlug();

  const x = await (await browser.newContext()).newPage();
  const o = await (await browser.newContext()).newPage();

  // The first guest in plays X.
  await x.goto(`tic-tac-toe/m/${slug}`);
  await expect(x.getByText("Game 1 · You are X")).toBeVisible();

  await o.goto(`tic-tac-toe/m/${slug}`);

  // X takes the top row; O answers in the middle row. X wins on its third move.
  const moves: Array<{ page: typeof x; cell: number }> = [
    { page: x, cell: 1 },
    { page: o, cell: 4 },
    { page: x, cell: 2 },
    { page: o, cell: 5 },
    { page: x, cell: 3 },
  ];

  for (const { page, cell } of moves) {
    await expect(page.getByText(/Your turn|O is open/)).toBeVisible();
    await page.getByLabel(`Cell ${cell}, empty`).click();
    await expect(page.getByLabel(new RegExp(`^Cell ${cell}, [XO]$`))).toBeVisible();
  }

  await expect(x.getByText("You won!")).toBeVisible();
  await expect(o.getByText("You lost")).toBeVisible();
});
