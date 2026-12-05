import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { GUEST_ROOM_CHAT } from "@projects/room-protocol/features";

import { newRoomSlug, takeTurn } from "../rooms/guests";
import { logTicker } from "../royalty/log-sheet";
import { recordFlow } from "./media";

async function untilYourTurn(page: Page, other?: Page) {
  await expect
    .poll(
      async () => {
        if (await page.getByText("Your turn", { exact: true }).isVisible()) {
          return true;
        }

        if (other && (await other.getByText("Your turn", { exact: true }).isVisible())) {
          await takeTurn(other);
        }

        return false;
      },
      { timeout: 60_000 },
    )
    .toBe(true);
}

// Solo: the ticker over the dock, the play log in a sheet above it, and a turn played with it open.
test("Royalty play log sheet (solo)", { tag: "@pr-media" }, async ({ browser }, testInfo) => {
  test.setTimeout(120_000);

  const flow = await recordFlow(browser, testInfo, "royalty-log-sheet");
  const page = flow.page;

  await page.goto("royalty");
  await untilYourTurn(page);
  await flow.snap("ticker");

  await logTicker(page).click();

  const sheet = page.getByRole("dialog", { name: "Play log" });

  await expect(sheet).toBeVisible();
  await flow.snap("log-open");

  await takeTurn(page);
  await expect(sheet).toBeVisible();
  await flow.snap("played-with-log-open");

  await flow.finish();
});

// A Room with chat: a message arrives (unread on the ticker), then the Player chats from the Chat
// tab while it's their turn and plays with the sheet still open. Guest Rooms carry chat only while
// `GUEST_ROOM_CHAT` is on.
test(
  "Royalty Log and Chat sheet: chatting on your turn",
  { tag: "@pr-media" },
  async ({ browser }, testInfo) => {
    test.skip(!GUEST_ROOM_CHAT, "guest Room chat is off (GUEST_ROOM_CHAT)");
    test.setTimeout(180_000);

    const flow = await recordFlow(browser, testInfo, "royalty-chat-sheet");
    const host = flow.page;
    const guest = await flow.other();
    const slug = newRoomSlug();

    await host.goto(`royalty/m/${slug}`);
    await guest.goto(`royalty/m/${slug}`);

    for (const page of [host, guest]) {
      await page.getByRole("button", { name: "Take a seat" }).click();
      await expect(page.getByText(/^You're in the \w+ Seat/)).toBeVisible();
    }

    await host.getByRole("button", { name: "Deal the first Game" }).click();
    await untilYourTurn(host, guest);

    // The other guest says hi: the ticker shows it, counted unread.
    await logTicker(guest).click();

    const guestSheet = guest.getByRole("dialog", { name: "Log and chat" });

    await guestSheet.getByRole("tab", { name: /^Chat/ }).click();
    await guestSheet.getByLabel("Message", { exact: true }).fill("good luck!");
    await guestSheet.getByRole("button", { name: "Send" }).click();

    await expect(logTicker(host)).toContainText(/1\s*unread/);
    await flow.snap("unread");

    await logTicker(host).click();

    const sheet = host.getByRole("dialog", { name: "Log and chat" });

    await sheet.getByRole("tab", { name: /^Chat/ }).click();
    await expect(sheet.getByText("good luck!")).toBeVisible();
    await sheet.getByLabel("Message", { exact: true }).fill("you too");
    await sheet.getByRole("button", { name: "Send" }).click();
    await expect(sheet.getByText("you too")).toBeVisible();
    await flow.snap("chatting-on-your-turn");

    await takeTurn(host);
    await expect(sheet).toBeVisible();
    await flow.snap("played-with-chat-open");

    await flow.finish();
  },
);
