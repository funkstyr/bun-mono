import { expect, test } from "@playwright/test";

import { chooseGameAction } from "../game-actions";
import { dragTouch } from "../touch";
import { recordFlow } from "./media";

// Royalty's Rules as a bottom sheet on a phone: it rises, reads to the end, springs back from a
// short drag and closes on a swipe down.
test(
  "Royalty Rules sheet: open, read, swipe away",
  { tag: "@pr-media" },
  async ({ browser }, testInfo) => {
    const flow = await recordFlow(browser, testInfo, "royalty-rules");
    const { page } = flow;

    await page.goto("royalty");
    await expect(page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option")).toHaveCount(
      13,
    );

    await chooseGameAction(page, "Rules");

    const sheet = page.getByRole("dialog", { name: "How to play Royalty" });

    await expect(sheet).toBeVisible();
    await flow.snap("rules-open");

    await sheet.getByRole("heading", { name: "After the game" }).scrollIntoViewIfNeeded();
    await flow.snap("rules-read");

    const box = await sheet.boundingBox();
    const grip = { x: (box?.x ?? 0) + (box?.width ?? 0) / 2, y: (box?.y ?? 0) + 12 };

    // A short, slow drag: the sheet follows the finger and springs back.
    await dragTouch(page, grip, 80, 20);
    await page.waitForTimeout(600);
    await expect(sheet).toBeVisible();

    // A swipe down closes it.
    await dragTouch(page, grip, (page.viewportSize()?.height ?? 0) - grip.y, 12);
    await expect(sheet).toBeHidden();
    await page.waitForTimeout(400);
    await flow.snap("rules-closed");

    await flow.finish();
  },
);
