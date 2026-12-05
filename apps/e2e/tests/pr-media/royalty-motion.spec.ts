import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { leadNow } from "../royalty/lead-now";
import { recordFlow } from "./media";

const TURN_MS = 20_000;

// The GIFs run at 8 fps, so motion plays at a quarter speed to show its frames.
const SLOWED = 0.25;

function handListbox(page: Page) {
  return page.getByRole("listbox", { name: /^Your hand/ });
}

function playable(page: Page) {
  return handListbox(page).getByRole("option").and(page.locator(':not([aria-disabled="true"])'));
}

function yourTurn(page: Page) {
  return page.getByText("Your turn", { exact: true });
}

async function openTable(page: Page): Promise<void> {
  await page.goto("royalty");
  await expect(handListbox(page).getByRole("option")).toHaveCount(13);
  await leadNow(page);
  await expect(yourTurn(page)).toBeVisible({ timeout: TURN_MS });

  const cdp = await page.context().newCDPSession(page);

  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: SLOWED });
}

test(
  "Royalty motion: your play flies from the fan, an opponent's from their Seat",
  { tag: "@pr-media" },
  async ({ browser }, testInfo) => {
    test.setTimeout(60_000);

    const flow = await recordFlow(browser, testInfo, "royalty-plays");
    const { page } = flow;

    await openTable(page);
    await flow.snap("your-turn");

    await playable(page).first().click();
    await page.getByRole("button", { name: "Play single", exact: true }).click();
    await expect(page.getByText("Top — You")).toBeVisible();
    await page.waitForTimeout(1500);
    await flow.snap("your-play");

    await expect(page.getByText(/Top — (North|East|South|West)$/)).toBeVisible({
      timeout: TURN_MS,
    });
    await page.waitForTimeout(1500);
    await flow.snap("opponent-play");

    await flow.finish();
  },
);

test(
  "Royalty motion: a won Trick goes back to its winner and the Table clears",
  { tag: "@pr-media" },
  async ({ browser }, testInfo) => {
    test.setTimeout(90_000);

    const flow = await recordFlow(browser, testInfo, "royalty-trick-won");
    const { page } = flow;

    await openTable(page);

    // Lead, then pass every turn until the Table clears for a new lead.
    await playable(page).first().click();
    await page.getByRole("button", { name: "Play single", exact: true }).click();
    await expect(page.getByText("Top — You")).toBeVisible();

    const pass = page.getByRole("button", { name: "Pass", exact: true });

    await expect(async () => {
      if ((await yourTurn(page).isVisible()) && (await pass.isEnabled())) {
        await pass.click();
      }

      await expect(page.getByText("No play yet", { exact: true })).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 60_000, intervals: [250] });

    await page.waitForTimeout(1500);
    await flow.snap("new-lead");

    await flow.finish();
  },
);
