import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../a11y";
import {
  expectFanStrips,
  expectInBottom,
  expectNoHorizontalOverflow,
  expectOnScreen,
  expectTapTargets,
  testInEachTheme,
} from "./layout";

// The bottom of a phone's screen a thumb reaches without moving the grip.
const THUMB_ZONE_PX = 160;

const PHONES = [
  { width: 375, height: 740 },
  { width: 390, height: 844 },
] as const;

function handListbox(page: Page) {
  return page.getByRole("listbox", { name: /^Your hand/ });
}

function hand(page: Page) {
  return handListbox(page).getByRole("option");
}

function passAndPlay(page: Page) {
  return [
    page.getByRole("button", { name: "Pass", exact: true }),
    page.getByRole("button", { name: "Play cards", exact: true }),
  ] as const;
}

// Below 640px the Table is the first screen: the strip of the three other Seats, the Table,
// and the dock with the whole hand in one fan and Pass/Play at the bottom, nothing to scroll.
for (const viewport of PHONES) {
  const size = `${viewport.width}x${viewport.height}`;

  testInEachTheme(`Royalty's Table fits a ${size} phone, the dock at the bottom`, async (page) => {
    await page.setViewportSize(viewport);
    await page.goto("royalty");
    await expect(hand(page)).toHaveCount(13);

    // The strip: the other three Seats (your own is the dock), each with its card count.
    const meters = page.getByRole("meter");

    await expect(meters).toHaveCount(3);
    await expectOnScreen(meters, `${size} strip`);
    await expect(
      page.getByRole("region", { name: "Your seat" }).getByText(/^\w?You$/),
    ).toBeHidden();

    // The whole hand in one overlapping row, each card's strip a 24×44 target, and Pass/Play
    // under it in thumb reach.
    await expectOnScreen(hand(page), `${size} hand`);

    const rows = await hand(page).evaluateAll(
      (cards) => new Set(cards.map((card) => Math.round(card.getBoundingClientRect().top))).size,
    );

    expect(rows, "the hand is one row").toBe(1);

    await expectFanStrips(handListbox(page), `${size} fan`);

    for (const button of passAndPlay(page)) {
      await expectInBottom(button, THUMB_ZONE_PX, `${size} ${await button.textContent()}`);
    }

    await expectNoHorizontalOverflow(page, `${size} Royalty Table`);
    await expectTapTargets(page.getByRole("region", { name: "Your seat" }), `${size} dock`);
    await expectNoSeriousA11yViolations(page, `${size} Royalty Table`);
  });
}

// On your turn the dock adds a one-line Quick select row that scrolls sideways, so the hand and
// Pass/Play keep their place.
testInEachTheme("Royalty's dock keeps its place on your turn", async (page) => {
  await page.goto("royalty");
  await expect(page.getByText("Your turn", { exact: true })).toBeVisible({ timeout: 30_000 });

  await expectOnScreen(hand(page), "your turn's hand");

  for (const button of passAndPlay(page)) {
    await expectInBottom(button, THUMB_ZONE_PX, "your turn's Pass/Play");
  }

  const quick = page.getByRole("button", { name: /^Select / });

  if ((await quick.count()) > 0) {
    const tops = await quick.evaluateAll(
      (buttons) => new Set(buttons.map((b) => Math.round(b.getBoundingClientRect().top))).size,
    );

    expect(tops, "Quick select is one row").toBe(1);
  }

  await expectNoHorizontalOverflow(page, "your turn's dock");
  await expectTapTargets(page.getByRole("region", { name: "Your seat" }), "your turn's dock");
  await expectNoSeriousA11yViolations(page, "your turn's dock");
});

// Tapping a card lifts it out of the fan; tapping it again puts it back. The Play button names
// what the selection would play.
testInEachTheme(
  "a tapped card lifts out of the fan, and drops back on a second tap",
  async (page) => {
    test.setTimeout(60_000);

    await page.goto("royalty");
    await expect(page.getByText("Your turn", { exact: true })).toBeVisible({ timeout: 30_000 });

    // One card, pinned by its name, so the locator can't move to another while it lifts.
    const name = await hand(page)
      .and(page.locator(':not([aria-disabled="true"])'))
      .first()
      .textContent();

    const card = hand(page)
      .filter({ hasText: name ?? "" })
      .first();

    const rest = (await card.boundingBox())?.y ?? 0;

    await card.click();
    await expect(card).toHaveAttribute("aria-selected", "true");
    await expect.poll(async () => rest - ((await card.boundingBox())?.y ?? 0)).toBeCloseTo(12, 0);
    await expect(page.getByRole("button", { name: "Play single", exact: true })).toBeVisible();
    await expectFanStrips(handListbox(page), "a lifted card's fan");
    await expectNoSeriousA11yViolations(page, "a lifted card");

    await card.click();
    await expect(card).toHaveAttribute("aria-selected", "false");
    await expect.poll(async () => (await card.boundingBox())?.y ?? 0).toBeCloseTo(rest, 0);
    await expect(page.getByRole("button", { name: "Play cards", exact: true })).toBeDisabled();
  },
);
