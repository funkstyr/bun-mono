import { expect, test } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../a11y";

test("plays a full game until a terminal state is rendered", async ({ page }) => {
  await page.goto("tic-tac-toe");

  await expect(page.getByRole("heading", { name: "Tic-tac-toe" })).toBeVisible();

  await page.getByLabel("Difficulty").getByRole("radio", { name: "Easy" }).click();
  await page.getByLabel("Side").getByRole("radio", { name: "X" }).click();

  const emptyCells = page.getByLabel(/^Cell \d+, empty$/);
  await expect(emptyCells).toHaveCount(9);
  await expectNoSeriousA11yViolations(page, "tic-tac-toe: empty board");

  const endBanner = page.getByText(/You won!|AI wins|Draw/);
  const yourTurn = page.getByText("Your turn", { exact: true });

  for (let move = 0; move < 5; move++) {
    if (await endBanner.isVisible()) {
      break;
    }

    await emptyCells.first().click();

    await expect
      .poll(
        async () => {
          if (await endBanner.isVisible()) {
            return "over";
          }

          if (await yourTurn.isVisible()) {
            return "ready";
          }

          return "waiting";
        },
        { timeout: 5000 },
      )
      .not.toBe("waiting");
  }

  await expect(endBanner).toBeVisible();
  await expectNoSeriousA11yViolations(page, "tic-tac-toe: finished game");
});
