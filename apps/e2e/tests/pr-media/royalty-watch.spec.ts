import { expect, test } from "@playwright/test";

import { WEB_URL } from "../../web-stack";
import { logTicker } from "../royalty/log-sheet";
import { recordFlow } from "./media";

// Watch mode is a dev tool, so it's captured from the signed-in app's `vite dev`: the four bot
// Seats over the Table, the ticker docked at the bottom, and the play log in a sheet above it.
test("Royalty Watch on a phone", { tag: "@pr-media" }, async ({ browser }, testInfo) => {
  test.setTimeout(120_000);

  const flow = await recordFlow(browser, testInfo, "royalty-watch");
  const page = flow.page;

  await page.goto(`${WEB_URL}/royalty/watch`);
  // `vite dev` floats its router and query devtools buttons over the dock; the product has none.
  await page.addStyleTag({
    content:
      'button[aria-label*="devtools" i], .tsqd-parent-container { display: none !important; }',
  });
  await expect(page.getByText(/Top — /).first()).toBeVisible({ timeout: 30_000 });
  await flow.snap("table");

  await logTicker(page).click();

  const sheet = page.getByRole("dialog", { name: "Play log" });

  await expect(sheet).toBeVisible();
  await flow.snap("log-open");

  // The bots play on with the sheet open.
  const logged = await sheet.getByRole("listitem").count();

  await expect(sheet.getByRole("listitem")).not.toHaveCount(logged, { timeout: 30_000 });
  await flow.snap("playing-with-log-open");

  await flow.finish();
});
