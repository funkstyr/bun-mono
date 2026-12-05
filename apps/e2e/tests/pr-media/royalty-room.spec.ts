import { expect, test } from "@playwright/test";

import { newRoomSlug, playTributeUntilDealt, playUntilGameEnds, takeTurn } from "../rooms/guests";
import { recordFlow } from "./media";

// The host's view of an online Room, from the Lobby to the session summary;
// a second guest takes a Seat beside them and bots fill the other two.
test(
  "Royalty online Room: Lobby to session summary",
  { tag: "@pr-media" },
  async ({ browser }, testInfo) => {
    test.setTimeout(360_000);

    const flow = await recordFlow(browser, testInfo, "royalty-room");
    const host = flow.page;
    const guest = await flow.other();
    const slug = newRoomSlug();

    await host.goto("royalty/m");
    await expect(host.getByRole("button", { name: /Quick match/ }).first()).toBeVisible();
    await flow.snap("lobby");

    await host.goto(`royalty/m/${slug}`);
    await expect(host.getByRole("button", { name: "Close Room" })).toBeVisible();
    await expect(host.getByRole("button", { name: "Take a seat" })).toBeVisible();
    await flow.snap("host-unseated");

    await guest.goto(`royalty/m/${slug}`);

    for (const page of [host, guest]) {
      await page.getByRole("button", { name: "Take a seat" }).click();
      await expect(page.getByRole("button", { name: "Leave seat" })).toBeVisible();
    }

    await host.getByRole("button", { name: "Deal the first Game" }).click();
    await expect(host.getByRole("listbox", { name: /^Your hand/ }).getByRole("option")).toHaveCount(
      13,
    );

    // Bots play their own turns; the other guest's are played for them.
    await expect
      .poll(
        async () => {
          if (await host.getByText("Your turn").isVisible()) {
            return true;
          }

          if (await guest.getByText("Your turn").isVisible()) {
            await takeTurn(guest);
          }

          return false;
        },
        { timeout: 60_000 },
      )
      .toBe(true);

    await flow.snap("seated-play");

    await playUntilGameEnds([host, guest], Date.now() + 240_000);
    await flow.snap("game-end");

    await expect(host.getByText(/ tribute$/)).toBeVisible({ timeout: 30_000 });
    await flow.snap("tribute");

    const until = Date.now() + 90_000;

    await Promise.all([playTributeUntilDealt(host, until), playTributeUntilDealt(guest, until)]);

    await host.getByRole("button", { name: "Close Room" }).click();
    await host.getByRole("alertdialog").getByRole("button", { name: "Close it" }).click();
    await expect(host.getByRole("dialog", { name: "Session summary" })).toBeVisible();
    await flow.snap("session-summary");

    await flow.finish();
  },
);
