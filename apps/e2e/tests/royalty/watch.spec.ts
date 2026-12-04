import { expect, test } from "@playwright/test";

// Watch mode and its sim panel are a dev tool (`import.meta.env.DEV`): the
// production build this project runs against has no such page.
test("the production build has no Watch mode", async ({ page }) => {
  await page.goto("royalty/watch");

  await expect(page.getByText("Not Found")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Royalty — Watch" })).toHaveCount(0);
});
