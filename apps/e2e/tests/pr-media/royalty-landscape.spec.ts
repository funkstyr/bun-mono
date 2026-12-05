import { expect, test } from "@playwright/test";

import { newRoomSlug } from "../rooms/guests";
import { recordFlow } from "./media";

// The PRD's audit phone on its side.
const SIDEWAYS = { width: 844, height: 390 } as const;

test(
  "Royalty on a phone held sideways: solo and a Room",
  { tag: "@pr-media" },
  async ({ browser }, testInfo) => {
    test.setTimeout(120_000);

    const flow = await recordFlow(browser, testInfo, "royalty-landscape", SIDEWAYS);
    const { page } = flow;
    const hand = page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option");

    await page.goto("royalty");
    await expect(hand).toHaveCount(13);
    await flow.snap("solo");

    await page.goto(`royalty/m/${newRoomSlug()}`);
    await page.getByRole("button", { name: "Take a seat" }).click();
    await page.getByRole("button", { name: "Deal the first Game" }).click();
    await expect(hand).toHaveCount(13);
    await flow.snap("room-seated");

    await flow.finish();
  },
);
