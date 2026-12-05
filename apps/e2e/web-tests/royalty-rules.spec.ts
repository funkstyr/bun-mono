import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { chooseGameAction } from "../tests/game-actions";
import { open } from "./users";

// The signed-in app renders the same Royalty page: Rules is a bottom sheet below 640px there too.
async function rulesBox(page: Page) {
  await open(page, "/royalty");
  await chooseGameAction(page, "Rules");

  const rules = page.getByRole("dialog", { name: "How to play Royalty" });

  await expect(rules).toBeVisible();

  return { rules, box: await rules.boundingBox(), viewport: page.viewportSize() };
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });

  test("Rules open as a bottom sheet and close", async ({ page }) => {
    const { rules, box, viewport } = await rulesBox(page);

    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(viewport?.height);

    await rules.getByRole("button", { name: "Close" }).click();
    await expect(rules).toBeHidden();
  });
});

test("on a wide screen Rules stay a centred dialog", async ({ page }) => {
  const { box, viewport } = await rulesBox(page);

  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThan((viewport?.height ?? 0) - 8);
});
