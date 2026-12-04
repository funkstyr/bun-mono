import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "./a11y";

// Every top-level page of the static app, scanned in both colour schemes, so a token that
// reads in one theme and not the other (contrast especially) fails here. The theme follows
// the system setting until the user picks one, so emulating the scheme is enough.
// Watch mode is dev-only and absent from this build (see royalty/watch.spec.ts).
const PAGES: ReadonlyArray<{ path: string; ready: (page: Page) => Promise<void> }> = [
  {
    path: "",
    ready: (page) => expect(page.getByRole("heading", { name: "Projects" })).toBeVisible(),
  },
  {
    path: "idle",
    ready: (page) => expect(page.getByRole("heading", { name: "Mining" })).toBeVisible(),
  },
  {
    path: "royalty",
    ready: (page) =>
      expect(page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option")).not.toHaveCount(
        0,
      ),
  },
  {
    path: "royalty/m",
    ready: (page) => expect(page.getByRole("heading", { level: 1 })).toBeVisible(),
  },
  {
    path: "tic-tac-toe",
    ready: (page) => expect(page.getByLabel(/^Cell \d+, empty$/)).toHaveCount(9),
  },
  {
    path: "tic-tac-toe/m",
    ready: (page) => expect(page.getByRole("heading", { level: 1 })).toBeVisible(),
  },
  {
    path: "timer",
    ready: (page) => expect(page.getByText("No workouts yet")).toBeVisible(),
  },
];

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    for (const { path, ready } of PAGES) {
      test(`/${path} has no serious a11y violations`, async ({ page }) => {
        await page.goto(path);
        await ready(page);

        await expectNoSeriousA11yViolations(page, `/${path} (${colorScheme})`);
      });
    }

    // Smithing with an empty inventory: every Action's 'Not enough …' refusal is on screen.
    test("Idle RPG refusals read in this theme", async ({ page }) => {
      await page.goto("idle");
      await page.getByRole("tab", { name: "Smithing" }).click();

      await expect(page.getByText(/^Not enough /).first()).toBeVisible();

      await expectNoSeriousA11yViolations(page, `idle: Smithing refusals (${colorScheme})`);
    });
  });
}
