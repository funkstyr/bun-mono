import { expect, test } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../tests/a11y";
import { newUser, open, signUp } from "./users";

// Every top-level page of the signed-in app, in both colour schemes (the theme follows the
// system setting until the user picks one). The games are the same packages the static app's
// tests/a11y-themes.spec.ts scans; here they run inside the web app's shell.
const SIGNED_OUT = ["/", "/login"] as const;

const SIGNED_IN = [
  "/dashboard",
  "/ai",
  "/chat",
  "/account",
  "/idle",
  "/royalty",
  "/royalty/m",
  "/tic-tac-toe",
  "/tic-tac-toe/m",
  "/timer",
] as const;

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test("signed-out pages have no serious a11y violations", async ({ page }) => {
      for (const path of SIGNED_OUT) {
        await open(page, path);
        await expect(page.getByRole("main")).toBeVisible();

        await expectNoSeriousA11yViolations(page, `${path} (${colorScheme}, signed out)`);
      }
    });

    test("signed-in pages have no serious a11y violations", async ({ page }) => {
      test.slow();

      await signUp(page, newUser("Contrast"));

      for (const path of SIGNED_IN) {
        await open(page, path);
        await expect(page.getByRole("main")).toBeVisible();
        await expect(page.getByRole("heading").first()).toBeVisible();

        await expectNoSeriousA11yViolations(page, `${path} (${colorScheme})`);
      }
    });
  });
}
