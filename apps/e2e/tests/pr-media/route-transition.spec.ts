import { expect, test } from "@playwright/test";

import { recordFlow } from "./media";

// A page change on a phone: home → Royalty → back, each a `route` view
// transition (the new page rises in under the header) where motion is on.
test(
  "Route transition: home to Royalty and back",
  { tag: "@pr-media" },
  async ({ browser }, testInfo) => {
    const flow = await recordFlow(browser, testInfo, "route-transition");
    const { page } = flow;

    await page.goto("./");
    await expect(page.getByRole("link", { name: "Open Royalty" })).toBeVisible();
    await flow.snap("home");

    await page.getByRole("link", { name: "Open Royalty" }).click();
    await expect(page.getByRole("heading", { name: "Royalty" })).toBeVisible();
    await flow.snap("royalty");

    await page.goBack();
    await expect(page.getByRole("link", { name: "Open Royalty" })).toBeVisible();
    await flow.snap("home-again");

    await page.getByRole("link", { name: "Open Tic-Tac-Toe" }).click();
    await expect(page.getByRole("heading", { name: "Tic-tac-toe" })).toBeVisible();
    await flow.snap("tic-tac-toe");

    await flow.finish();
  },
);
