import { expect } from "@playwright/test";

import { settleAnimations } from "../a11y";
import { expectNoHorizontalOverflow, expectTapTargets, testInEachTheme } from "./layout";

testInEachTheme("the workout timer's library, editor and runner fit a phone", async (page) => {
  await page.clock.install();
  await page.goto("timer");

  await page.getByRole("tab", { name: "Sets" }).click();

  await expect(page.getByText("No saved sets yet")).toBeVisible();
  await expectTapTargets(page.getByRole("main"), "empty Sets tab");

  await page.getByRole("button", { name: "Create set" }).click();

  const editor = page.getByRole("dialog", { name: "New set" });

  await editor.getByLabel("Name").fill("Quick");
  await settleAnimations(page);

  // Minutes and seconds share one row even with 44px steppers.
  const minutes = await editor.getByLabel("Active Minutes").boundingBox();
  const seconds = await editor.getByLabel("Active Seconds").boundingBox();

  expect(seconds?.y).toBe(minutes?.y);

  await expectNoHorizontalOverflow(page, "set editor");
  await expectTapTargets(editor, "set editor");

  await editor.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("button", { name: "Start Quick" })).toBeVisible();
  await expectNoHorizontalOverflow(page, "Sets list");
  await expectTapTargets(page.getByRole("main"), "Sets list");

  await page.getByRole("button", { name: "Start Quick" }).click();

  await expect(page.getByText("GET READY", { exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page, "runner");
  await expectTapTargets(page.locator("body"), "runner");
});
