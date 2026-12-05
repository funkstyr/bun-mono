import { expect, test } from "@playwright/test";

// At 1024px the Table keeps its wide arrangement: the other Seats over the top Hand over your
// Seat (its name, Pass and Play above the hand), with the play log beside them.
test("Royalty keeps its wide layout at 1024px", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("royalty");

  const seat = page.getByRole("region", { name: "Your seat" });
  const hand = page.getByRole("listbox", { name: /^Your hand/ });

  await expect(hand.getByRole("option")).toHaveCount(13);
  await expect(seat.getByText(/^\w?You$/)).toBeVisible();

  const strip = await page.getByRole("meter").first().boundingBox();

  const top = await page
    .getByText(/^No play yet$|Top — /)
    .first()
    .boundingBox();

  const seatBox = await seat.boundingBox();
  const pass = await seat.getByRole("button", { name: "Pass", exact: true }).boundingBox();
  const handBox = await hand.boundingBox();
  const log = await page.getByRole("button", { name: /^Play log/ }).boundingBox();

  expect(strip?.y ?? 0).toBeLessThan(top?.y ?? 0);
  expect(top?.y ?? 0).toBeLessThan(seatBox?.y ?? 0);
  expect(pass?.y ?? 0).toBeLessThan(handBox?.y ?? 0);

  // The log is a column beside the Table, level with the strip.
  expect(log?.x ?? 0).toBeGreaterThan((seatBox?.x ?? 0) + (seatBox?.width ?? 0));
  expect(Math.abs((log?.y ?? 0) - (strip?.y ?? 0))).toBeLessThan(80);
});
