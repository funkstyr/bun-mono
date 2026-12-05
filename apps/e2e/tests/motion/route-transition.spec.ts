import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { recordViewTransitions, viewTransitions } from "./view-transitions";

function nav(page: Page) {
  return page.getByRole("navigation", { name: "Primary" });
}

async function homeToRoyaltyAndBack(page: Page): Promise<void> {
  await page.goto("./");
  await expect(page.getByRole("link", { name: "Open Royalty" })).toBeVisible();

  await nav(page).getByRole("link", { name: "Royalty", exact: true }).click();
  await expect(page).toHaveURL(/\/royalty$/);
  await expect(page.getByRole("heading", { name: "Royalty" })).toBeVisible();

  await page.goBack();
  await expect(page.getByRole("link", { name: "Open Royalty" })).toBeVisible();
}

test.describe("with motion", () => {
  test.use({ reducedMotion: "no-preference" });

  test("a page change runs as a route view transition from the motion tokens", async ({ page }) => {
    await recordViewTransitions(page);
    await homeToRoyaltyAndBack(page);

    await expect.poll(async () => (await viewTransitions(page)).length).toBe(2);

    const [forward] = await viewTransitions(page);

    expect(forward?.types).toEqual(["route"]);

    // The new page rises in over --motion-base, the old one fades over --motion-fast.
    await expect
      .poll(async () => (await viewTransitions(page))[0]?.animations)
      .toEqual(
        expect.arrayContaining([
          expect.objectContaining({ pseudo: "::view-transition-new(page)", ms: 200 }),
          expect.objectContaining({ pseudo: "::view-transition-old(page)", ms: 120 }),
        ]),
      );
  });

  test("a page change still navigates without View Transitions", async ({ page }) => {
    await recordViewTransitions(page, { supported: false });
    await homeToRoyaltyAndBack(page);

    expect(await viewTransitions(page)).toEqual([]);
  });
});

test("under reduced motion a page change navigates with no view transition", async ({ page }) => {
  await recordViewTransitions(page);
  await homeToRoyaltyAndBack(page);

  expect(await viewTransitions(page)).toEqual([]);
});
