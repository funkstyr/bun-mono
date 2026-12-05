import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { settleAnimations } from "../a11y";

// WCAG 2.5.5's target size, the one core-ui's `pointer: coarse` rule sets.
const MIN_TARGET_PX = 44;

export const THEMES = ["light", "dark"] as const;

// Runs `body` once per colour scheme, each as its own test named "<title> (<theme>)".
export function testInEachTheme(
  title: string,
  body: (page: Page, theme: (typeof THEMES)[number]) => Promise<void>,
) {
  for (const theme of THEMES) {
    test(`${title} (${theme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });

      await body(page, theme);
    });
  }
}

// Fails if anything on the page is wider than the viewport, naming the widest offenders.
export async function expectNoHorizontalOverflow(page: Page, context: string) {
  await settleAnimations(page);

  const overflow = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;

    return [...document.querySelectorAll<HTMLElement>("body *")]
      .flatMap((el) => {
        if (el.getBoundingClientRect().right <= width + 1) {
          return [];
        }

        // Content inside a box that scrolls sideways (a phone dock's Quick select row) is that
        // box's to scroll, not the page's.
        for (
          let up = el.parentElement;
          up !== null && up !== document.body;
          up = up.parentElement
        ) {
          if (["auto", "scroll"].includes(getComputedStyle(up).overflowX)) {
            return [];
          }
        }

        return [`${el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 30)}"`];
      })
      .slice(0, 5);
  });

  expect(overflow, `content wider than the viewport on ${context}`).toEqual([]);
}

// The same check scoped to the page's `main`, for pages served by `vite dev` (the `web` stack):
// it also renders the closed router devtools panel off-screen, which the whole-page check counts.
export async function expectNoOverflowInMain(page: Page, context: string) {
  await settleAnimations(page);

  const overflow = await page.locator("main").evaluate((main) => {
    const width = document.documentElement.clientWidth;

    return [main, ...main.querySelectorAll<HTMLElement>("*")].flatMap((el) =>
      el.getBoundingClientRect().right > width + 1
        ? [`${el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 30)}"`]
        : [],
    );
  });

  expect(overflow, `content wider than the viewport on ${context}`).toEqual([]);
}

// Fails if any visible control in `scope` is under 44px either way, listing each with its size.
// Measured in one pass, so a live screen (a running timer or Action) can't change under it.
export async function expectTapTargets(scope: Locator, context: string) {
  await settleAnimations(scope.page());

  const small = await scope
    .locator(
      "button, [role=option], [role=radio], [role=tab], [role=menuitem], input:not([type=radio], [type=checkbox], [type=hidden])",
    )
    .evaluateAll(
      (controls, min) =>
        controls.flatMap((el) => {
          // A control inside a <label> (a switch) is pressed through the whole label.
          const box = (el.closest("label") ?? el).getBoundingClientRect();

          // Unrendered, or a 1px visually-hidden input that isn't the thing tapped.
          const hidden = !el.checkVisibility() || box.width <= 1 || box.height <= 1;
          const bigEnough = box.width >= min - 0.5 && box.height >= min - 0.5;

          if (hidden || bigEnough) {
            return [];
          }

          const name = el.getAttribute("aria-label") ?? el.textContent;

          return [`"${name.trim()}" ${Math.round(box.width)}x${Math.round(box.height)}`];
        }),
      MIN_TARGET_PX,
    );

  expect(small, `tap targets under ${MIN_TARGET_PX}px on ${context}`).toEqual([]);
}

// Fails unless every element `targets` matches lies wholly on screen, as the page first shows it.
export async function expectOnScreen(targets: Locator, context: string) {
  const page = targets.page();

  await settleAnimations(page);

  const viewport = page.viewportSize() ?? { width: 0, height: 0 };

  const off = await targets.evaluateAll(
    (els, { width, height }) =>
      els.flatMap((el) => {
        const box = el.getBoundingClientRect();

        const inside =
          box.left >= -0.5 &&
          box.top >= -0.5 &&
          box.right <= width + 0.5 &&
          box.bottom <= height + 0.5;

        return inside ? [] : [`"${el.textContent.trim()}" at ${Math.round(box.top)}`];
      }),
    viewport,
  );

  expect(await targets.count(), `nothing to find on ${context}`).toBeGreaterThan(0);
  expect(off, `off screen on ${context} (${viewport.width}x${viewport.height})`).toEqual([]);
}

// Fails if the page scrolls up or down: a phone's Royalty Table is one screen, so any scroll
// slides the strip under the header.
export async function expectNoVerticalScroll(page: Page, context: string) {
  await settleAnimations(page);

  const { scrollHeight, innerHeight } = await page.evaluate(() => ({
    scrollHeight: document.scrollingElement?.scrollHeight ?? 0,
    innerHeight: window.innerHeight,
  }));

  expect(scrollHeight, `${context} scrolls (${innerHeight}px tall)`).toBeLessThanOrEqual(
    innerHeight,
  );
}

// Fails unless `target` sits in the bottom `px` of the viewport (in thumb reach).
export async function expectInBottom(target: Locator, px: number, context: string) {
  const page = target.page();
  const height = page.viewportSize()?.height ?? 0;
  const box = await target.boundingBox();

  expect(box, `${context} isn't rendered`).not.toBeNull();
  expect(box?.y ?? 0, `${context} above the bottom ${px}px`).toBeGreaterThanOrEqual(height - px);
  expect((box?.y ?? 0) + (box?.height ?? 0), `${context} below the screen`).toBeLessThanOrEqual(
    height,
  );
}

// A hand's fan overlaps its cards, so a card is tapped by the strip the next card leaves showing.
// WCAG 2.5.8's minimum, the deliberate exception to the 44px rule for the fan alone.
const MIN_STRIP_PX = { width: 24, height: 44 } as const;

// Fails unless every card in the fan `listbox` shows a strip of at least 24×44 (in its own row,
// when the hand takes two), listing each that doesn't with the size it shows.
export async function expectFanStrips(listbox: Locator, context: string) {
  await settleAnimations(listbox.page());

  const small = await listbox.getByRole("option").evaluateAll(
    (cards, min) =>
      cards.flatMap((card, i) => {
        const box = card.getBoundingClientRect();
        const following = cards[i + 1]?.getBoundingClientRect();
        // A fan too big for one row has two: the next card only covers this one in its own row.
        const next = following !== undefined && following.top < box.bottom ? following : undefined;
        const width = Math.min(box.right, next?.left ?? box.right) - box.left;

        if (width >= min.width - 0.5 && box.height >= min.height - 0.5) {
          return [];
        }

        return [`"${card.textContent.trim()}" ${Math.round(width)}x${Math.round(box.height)}`];
      }),
    MIN_STRIP_PX,
  );

  expect(await listbox.getByRole("option").count(), `no cards on ${context}`).toBeGreaterThan(0);
  expect(small, `card strips under 24x44 on ${context}`).toEqual([]);
}
