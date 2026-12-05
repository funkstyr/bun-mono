import { expect, test } from "@playwright/test";

import { openGameActions } from "../game-actions";
import { recordFlow } from "./media";

// The Vibrate setting in Royalty's Game actions on a phone: off by default, then on.
test("Royalty: the Vibrate setting", { tag: "@pr-media" }, async ({ browser }, testInfo) => {
  const flow = await recordFlow(browser, testInfo, "royalty-vibrate");
  const { page } = flow;

  await page.goto("royalty");
  await expect(page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option")).toHaveCount(
    13,
  );

  await openGameActions(page);

  const vibrate = page.getByRole("switch", { name: "Vibrate" });

  await expect(vibrate).toHaveAttribute("aria-checked", "false");
  await flow.snap("vibrate-off");

  await vibrate.click();
  await expect(vibrate).toHaveAttribute("aria-checked", "true");
  await flow.snap("vibrate-on");

  await page.keyboard.press("Escape");
  await flow.finish();
});
