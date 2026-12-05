import { expect, test } from "@playwright/test";

import { gameAction, openGameActions } from "../game-actions";
import { newRoomSlug } from "../rooms/guests";
import { recordFlow } from "./media";

// The merged game header on a phone: one bar over the Table, the game's actions in ⋯.
test(
  "Game header: Royalty solo and its ⋯ menu",
  { tag: "@pr-media" },
  async ({ browser }, testInfo) => {
    const flow = await recordFlow(browser, testInfo, "game-header-solo");
    const { page } = flow;

    await page.goto("royalty");
    await expect(page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option")).toHaveCount(
      13,
    );
    await flow.snap("table");

    const menu = await openGameActions(page);

    await flow.snap("game-actions");

    await gameAction(menu, "Rules").click();
    await expect(page.getByRole("dialog", { name: "How to play Royalty" })).toBeVisible();
    await flow.snap("rules");

    await page.keyboard.press("Escape");
    await flow.finish();
  },
);

test(
  "Game header: a Royalty Room and its ⋯ menu",
  { tag: "@pr-media" },
  async ({ browser }, testInfo) => {
    test.setTimeout(120_000);

    const flow = await recordFlow(browser, testInfo, "game-header-room");
    const host = flow.page;

    await host.goto(`royalty/m/${newRoomSlug()}`);
    await host.getByRole("button", { name: "Take a seat" }).click();
    await host.getByRole("button", { name: "Deal the first Game" }).click();
    await expect(host.getByRole("listbox", { name: /^Your hand/ }).getByRole("option")).toHaveCount(
      13,
    );
    await flow.snap("table");

    const menu = await openGameActions(host);

    await flow.snap("game-actions");

    await gameAction(menu, "Close Room").click();
    await expect(host.getByRole("alertdialog")).toBeVisible();
    await flow.snap("close-room");

    await host.getByRole("alertdialog").getByRole("button", { name: "Keep playing" }).click();
    await flow.finish();
  },
);
