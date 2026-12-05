import { expect } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../a11y";
import { expectNoHorizontalOverflow, expectOnScreen, testInEachTheme } from "./layout";

// A phone on its side only has to fit: the Table on the left, the dock on the right, no
// sideways scrolling, and Pass/Play and every card on screen.
testInEachTheme("Royalty fits a phone held sideways", async (page) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("royalty");

  const hand = page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option");

  await expect(hand).toHaveCount(13);

  await expectNoHorizontalOverflow(page, "Royalty sideways");
  await expectOnScreen(hand, "Royalty sideways hand");
  await expectOnScreen(page.getByRole("button", { name: "Pass", exact: true }), "Pass");
  await expectOnScreen(page.getByRole("button", { name: "Play cards", exact: true }), "Play");

  // Two columns: the dock beside the Table, not under it.
  const table = await page
    .getByText(/^No play yet$|Top — /)
    .first()
    .boundingBox();

  const dock = await page.getByRole("region", { name: "Your seat" }).boundingBox();

  expect(dock?.x ?? 0).toBeGreaterThan((table?.x ?? 0) + (table?.width ?? 0) - 1);

  await expectNoSeriousA11yViolations(page, "Royalty sideways");
});
