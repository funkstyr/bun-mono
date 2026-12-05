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
      .flatMap((el) =>
        el.getBoundingClientRect().right > width + 1
          ? [`${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 30)}"`]
          : [],
      )
      .slice(0, 5);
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
          const box = el.getBoundingClientRect();

          // Unrendered, or a 1px visually-hidden input that isn't the thing tapped.
          const hidden = !el.checkVisibility() || box.width <= 1 || box.height <= 1;
          const bigEnough = box.width >= min - 0.5 && box.height >= min - 0.5;

          if (hidden || bigEnough) {
            return [];
          }

          const name = el.getAttribute("aria-label") ?? el.textContent ?? "";

          return [`"${name.trim()}" ${Math.round(box.width)}x${Math.round(box.height)}`];
        }),
      MIN_TARGET_PX,
    );

  expect(small, `tap targets under ${MIN_TARGET_PX}px on ${context}`).toEqual([]);
}
