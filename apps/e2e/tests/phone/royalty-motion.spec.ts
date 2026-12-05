import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { recordViewTransitions, viewTransitions } from "../motion/view-transitions";
import type { RecordedTransition } from "../motion/view-transitions";
import { leadNow } from "../royalty/lead-now";

const TURN_MS = 20_000;

function handListbox(page: Page) {
  return page.getByRole("listbox", { name: /^Your hand/ });
}

function playable(page: Page) {
  return handListbox(page).getByRole("option").and(page.locator(':not([aria-disabled="true"])'));
}

function yourTurn(page: Page) {
  return page.getByText("Your turn", { exact: true });
}

async function playOneCard(page: Page): Promise<void> {
  await playable(page).first().click();
  await page.getByRole("button", { name: /^Play single$/ }).click();
}

// Your turn: pass when you may, otherwise lead your first playable card as a single.
async function passOrLead(page: Page): Promise<void> {
  const pass = page.getByRole("button", { name: "Pass", exact: true });

  if (await pass.isEnabled()) {
    await pass.click();

    return;
  }

  await playOneCard(page);
}

// The groups of a play's transitions whose name starts with `prefix` (`card-`, `seat-`).
function groups(transitions: ReadonlyArray<RecordedTransition>, prefix: string) {
  return transitions
    .filter((t) => t.types.includes("royalty-play"))
    .flatMap((t) => t.animations)
    .filter((a) => a.pseudo.startsWith(`::view-transition-group(${prefix}`));
}

async function openTable(page: Page): Promise<void> {
  await page.goto("royalty");
  await expect(handListbox(page).getByRole("option")).toHaveCount(13);
  await leadNow(page);
  await expect(yourTurn(page)).toBeVisible({ timeout: TURN_MS });
}

test.describe("with motion", () => {
  test.use({ reducedMotion: "no-preference" });

  test("your play flies from the fan, an opponent's from their Seat, and play goes on", async ({
    page,
  }) => {
    test.setTimeout(90_000);

    await recordViewTransitions(page);
    await openTable(page);

    await playOneCard(page);
    await expect(page.getByText("Top — You")).toBeVisible();

    // The played card moves on the card spring, by transform alone.
    await expect
      .poll(async () => groups(await viewTransitions(page), "card-"))
      .toEqual([expect.objectContaining({ ms: 320, properties: ["transform"] })]);

    // A bot's play comes out of its Seat in the strip.
    await expect
      .poll(async () => groups(await viewTransitions(page), "seat-").length, { timeout: TURN_MS })
      .toBeGreaterThan(0);

    for (const group of groups(await viewTransitions(page), "seat-")) {
      expect(group.properties).toEqual(["transform"]);
    }

    // Play goes on through the animations until a Trick is won and the Table clears.
    await expect(async () => {
      if (await yourTurn(page).isVisible()) {
        await passOrLead(page);
      }

      const won = (await viewTransitions(page)).filter((t) =>
        t.types.includes("royalty-trick-won"),
      );

      expect(won.length).toBeGreaterThan(0);
    }).toPass({ timeout: 60_000, intervals: [250] });

    await expect(yourTurn(page)).toBeVisible({ timeout: TURN_MS });
    await passOrLead(page);
  });

  test("the Seat to play pulses", async ({ page }) => {
    await openTable(page);
    await playOneCard(page);

    const seat = page.locator("section[data-turn]");

    await expect(seat).toBeVisible({ timeout: TURN_MS });

    expect(
      await seat.evaluate((el) => getComputedStyle(el, "::after").animationIterationCount),
    ).toBe("infinite");
  });
});

test.describe("under reduced motion", () => {
  test("a play lands at once, with no view transition", async ({ page }) => {
    await recordViewTransitions(page);
    await openTable(page);

    await playOneCard(page);
    await expect(page.getByText("Top — You")).toBeVisible();

    expect(await viewTransitions(page)).toEqual([]);
  });

  test("the Seat to play keeps its ring, without the pulse", async ({ page }) => {
    await openTable(page);
    await playOneCard(page);

    const seat = page.locator("section[data-turn]");

    await expect(seat).toBeVisible({ timeout: TURN_MS });

    expect(await seat.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe("none");
    expect(await seat.evaluate((el) => getComputedStyle(el, "::after").opacity)).toBe("0");
  });
});
