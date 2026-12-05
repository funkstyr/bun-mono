import { expect, test } from "@playwright/test";

import { recordFlow } from "./media";

// The Royalty Lobby on a phone: its first screen, Hide full tables switched on,
// Room options open, then a Quick match into a Room.
test(
  "Royalty Lobby: first screen, Hide full tables, Room options, Quick match",
  { tag: "@pr-media" },
  async ({ browser }, testInfo) => {
    const flow = await recordFlow(browser, testInfo, "royalty-lobby");
    const { page } = flow;

    await page.goto("royalty/m");
    await expect(page.getByRole("heading", { name: "Open games" })).toBeVisible();
    await flow.snap("lobby");

    await page.getByRole("switch", { name: "Hide full tables" }).click();
    await expect(page.getByRole("switch", { name: "Hide full tables" })).toBeChecked();
    await flow.snap("hide-full-tables");

    await page.getByRole("button", { name: "Room options" }).click();
    await page.getByRole("radio", { name: "Public" }).click();
    await expect(page.getByRole("button", { name: "Open a public Room" })).toBeVisible();
    await flow.snap("room-options");

    await page.getByRole("button", { name: "Quick match" }).click();
    await expect(page).toHaveURL(/\/royalty\/m\/\w+/);
    await expect(page.getByRole("button", { name: "Take a seat" })).toBeVisible();
    await flow.snap("quick-match");

    await flow.finish();
  },
);
