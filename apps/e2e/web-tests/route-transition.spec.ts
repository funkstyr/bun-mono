import { expect, test } from "@playwright/test";

import { recordViewTransitions, viewTransitions } from "../tests/motion/view-transitions";
import { open } from "./users";

// The signed-in app's router runs page changes as `route` view transitions
// too (core-ui's routeViewTransition), on the same AppShell page.
test.use({ reducedMotion: "no-preference" });

test("a page change runs as a route view transition", async ({ page }) => {
  await recordViewTransitions(page);
  await open(page, "/");

  await page
    .getByRole("navigation", { name: "Primary" })
    .getByRole("link", { name: "Royalty", exact: true })
    .click();
  await expect(page).toHaveURL(/\/royalty$/);
  await expect(page.getByRole("heading", { name: "Royalty" })).toBeVisible();

  await expect
    .poll(async () => (await viewTransitions(page)).map((t) => t.types))
    .toEqual([["route"]]);
});
