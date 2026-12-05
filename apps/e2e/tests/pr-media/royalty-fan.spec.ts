import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { leadNow } from "../royalty/lead-now";
import { recordFlow } from "./media";

const TURN_MS = 20_000;

function handListbox(page: Page) {
  return page.getByRole("listbox", { name: /^Your hand/ });
}

function playable(page: Page) {
  return handListbox(page).getByRole("option").and(page.locator(':not([aria-disabled="true"])'));
}

// Two cards of one rank, on a lead.
async function pairToPlay(page: Page): Promise<[Locator, Locator] | null> {
  // The hand's name carries the goal: on a lead ("Lead any hand") any pair the hand holds is legal.
  const goal = await handListbox(page).evaluate((el) =>
    (el.getAttribute("aria-labelledby") ?? "")
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent ?? "")
      .join(" "),
  );

  if (!goal.includes("Lead any hand")) {
    return null;
  }

  const texts = await playable(page).allTextContents();
  const ranks = texts.map((text) => text.slice(0, -1));

  for (const [i, rank] of ranks.entries()) {
    const j = ranks.indexOf(rank, i + 1);

    if (j !== -1) {
      return [playable(page).nth(i), playable(page).nth(j)];
    }
  }

  return null;
}

test(
  "Royalty's fan: the whole hand in one row, doubles lifted and played",
  { tag: "@pr-media" },
  async ({ browser }, testInfo) => {
    test.setTimeout(60_000);

    const flow = await recordFlow(browser, testInfo, "royalty-fan");
    const { page } = flow;

    await page.goto("royalty");
    await expect(handListbox(page).getByRole("option")).toHaveCount(13);
    await flow.snap("fan");

    await leadNow(page);
    await expect(page.getByText("Your turn", { exact: true })).toBeVisible({ timeout: TURN_MS });

    const pair = await pairToPlay(page);

    if (pair === null) {
      throw new Error("the dealt hand holds no pair");
    }

    const [first, second] = pair;

    await first.click();
    await flow.snap("one-lifted");

    await second.click();
    await expect(page.getByRole("button", { name: "Play doubles", exact: true })).toBeEnabled();
    await flow.snap("pair-lifted");

    await page.getByRole("button", { name: "Play doubles", exact: true }).click();
    await expect(page.getByText("Top — You")).toBeVisible();
    await flow.snap("pair-played");

    await flow.finish();
  },
);
