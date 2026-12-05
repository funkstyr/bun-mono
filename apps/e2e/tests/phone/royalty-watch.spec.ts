import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { WEB_URL } from "../../web-stack";
import { open } from "../../web-tests/users";
import { expectNoSeriousA11yViolations, settleAnimations } from "../a11y";
import { recordViewTransitions, viewTransitions } from "../motion/view-transitions";
import { logTicker } from "../royalty/log-sheet";
import { dragTouch } from "../touch";
import {
  expectInBottom,
  expectNoOverflowInMain,
  expectOnScreen,
  expectTapTargets,
  testInEachTheme,
} from "./layout";

// Watch mode is a dev tool (`import.meta.env.DEV`): only the signed-in app's `vite dev` serves it.
test.use({ baseURL: WEB_URL });

// The ticker sits at the bottom of the screen, where a seated Player's hand would be.
const THUMB_ZONE_PX = 120;

async function watch(page: Page) {
  await open(page, "/royalty/watch");
  await expect(page.getByRole("heading", { level: 1, name: "Royalty — Watch" })).toBeVisible();
  // The bots have played: the ticker shows a play or a pass.
  await expect(logTicker(page)).not.toContainText(/^Log:?\s*$/, { timeout: 30_000 });
}

async function openLog(page: Page): Promise<Locator> {
  await logTicker(page).click();

  const sheet = page.getByRole("dialog", { name: "Play log" });

  await expect(sheet).toBeVisible();
  await settleAnimations(page);

  return sheet;
}

// Below 640px Watch is a phone Table like a seated Player's: the four bot Seats on top, the Table
// filling the middle and the ticker docked at the bottom, with no hand and no Pass/Play. The play
// log is a sheet over the Table, never stacked under it.
testInEachTheme("Royalty Watch is a phone Table with the ticker docked", async (page) => {
  test.setTimeout(90_000);

  await watch(page);

  await expect(page.getByRole("meter")).toHaveCount(4);
  await expectOnScreen(page.getByRole("meter"), "the watched strip");
  await expect(page.getByText(/^No play yet$|Top — /).first()).toBeVisible();

  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pass", exact: true })).toHaveCount(0);

  // No log under the Table: the side panel is hidden, the ticker is in thumb reach.
  await expect(page.getByRole("button", { name: /^Play log/ })).toBeHidden();
  await expectInBottom(logTicker(page), THUMB_ZONE_PX, "the ticker");

  await expectNoOverflowInMain(page, "the watched Table");
  await expectTapTargets(page.locator("main"), "the watched Table");
  await expectNoSeriousA11yViolations(page, "the watched Table");

  const sheet = await openLog(page);

  await expect(sheet.getByRole("tab")).toHaveCount(0);
  await expect(sheet.getByRole("region", { name: "Play log entries" })).toBeVisible();
  await expectTapTargets(sheet, "the watched Log sheet");
  await expectNoSeriousA11yViolations(page, "the watched Log sheet");

  // From inside the sheet, Escape closes it and hands focus back to the ticker.
  await sheet.getByRole("region", { name: "Play log entries" }).focus();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(logTicker(page)).toBeFocused();

  // A press on the Table closes it.
  await openLog(page);
  await page.getByRole("meter").first().click();
  await expect(sheet).toBeHidden();

  // So does a swipe down.
  const swiped = await openLog(page);
  const box = await swiped.boundingBox();

  await dragTouch(page, { x: (box?.x ?? 0) + 40, y: (box?.y ?? 0) + 30 }, 400);
  await expect(swiped).toBeHidden();
});

// The docked layout keeps Watch's play motion: a bot's play comes out of its Seat in the strip.
test.describe("with motion", () => {
  test.use({ reducedMotion: "no-preference" });

  test("a bot's play in Watch flies from its Seat to the Table", async ({ page }) => {
    test.setTimeout(60_000);

    await recordViewTransitions(page);
    await watch(page);

    await expect
      .poll(
        async () =>
          (await viewTransitions(page))
            .filter((t) => t.types.includes("royalty-play"))
            .flatMap((t) => t.animations)
            .filter((a) => a.pseudo.startsWith("::view-transition-group(seat-")).length,
        { timeout: 30_000 },
      )
      .toBeGreaterThan(0);
  });
});
