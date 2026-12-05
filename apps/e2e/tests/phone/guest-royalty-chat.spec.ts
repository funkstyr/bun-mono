import { expect, test } from "@playwright/test";

import { GUEST_ROOM_CHAT } from "@projects/room-protocol/features";

import { e2ePorts } from "../../ports";
import { expectNoSeriousA11yViolations, settleAnimations } from "../a11y";
import { newRoomSlug } from "../rooms/guests";
import { logTicker } from "../royalty/log-sheet";
import { expectNoHorizontalOverflow, expectTapTargets, testInEachTheme } from "./layout";

// Guest Room chat is behind a flag (each message is a Durable Object write).
test.skip(!GUEST_ROOM_CHAT, "guest Room chat is off (GUEST_ROOM_CHAT)");

// Guest Rooms live on the rooms-worker, so this phone spec runs against the
// static build pointed at it (the `rooms` site) rather than the plain one.
test.use({ baseURL: `http://localhost:${e2ePorts.roomsSite}/projects/` });

// On a phone the chat is the Chat tab of the Log/Chat sheet over the Table.
testInEachTheme("a guest Royalty Room's chat fits a phone, seated or not", async (page) => {
  await page.goto(`royalty/m/${newRoomSlug()}`);

  await logTicker(page).click();

  const sheet = page.getByRole("dialog", { name: "Log and chat" });

  await sheet.getByRole("tab", { name: /^Chat/ }).click();
  await settleAnimations(page);

  const message = sheet.getByLabel("Message", { exact: true });

  await expect(message).toBeDisabled();
  await expect(sheet.getByText(/Take a Seat to chat/)).toBeVisible();
  await expectNoHorizontalOverflow(page, "guest Royalty Room chat, watching");
  await expectNoSeriousA11yViolations(page, "guest Royalty Room chat, watching");

  // The dock stays usable under the open sheet.
  await page.getByRole("button", { name: "Take a seat" }).click();
  await expect(message).toBeEnabled();
  await message.fill("hello from a phone");

  await expectNoHorizontalOverflow(page, "guest Royalty Room chat, seated");
  await expectTapTargets(sheet, "guest Room chat");

  await sheet.getByRole("button", { name: "Send" }).click();

  const line = sheet.getByRole("listitem").filter({ hasText: "hello from a phone" });

  // The founding guest takes the first free Seat, North: chat names them by it.
  await expect(line).toContainText("North");
  await expect(line).not.toContainText(/g-[0-9a-f]{4}|Former member/);
});
