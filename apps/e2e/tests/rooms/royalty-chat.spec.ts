import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { GUEST_ROOM_CHAT } from "@projects/room-protocol/features";

import { expectNoSeriousA11yViolations } from "../a11y";
import { chooseGameAction } from "../game-actions";
import { guests, newRoomSlug } from "./guests";

// Guest Room chat is behind a flag (each message is a Durable Object write).
test.skip(!GUEST_ROOM_CHAT, "guest Room chat is off (GUEST_ROOM_CHAT)");

const chatOf = (page: Page) => page.getByRole("region", { name: "Room chat" });

const messageOf = (page: Page) => chatOf(page).getByLabel("Message", { exact: true });

// The chat's line for `text`: who sent it, then the text.
const lineOf = (page: Page, text: string) =>
  chatOf(page).getByRole("listitem").filter({ hasText: text });

// A guest is named by their Seat, never by an id fragment or as gone.
async function expectNoUnnamedSenders(page: Page): Promise<void> {
  await expect(chatOf(page).getByText(/\bg-[0-9a-f]{4}/)).toHaveCount(0);
  await expect(chatOf(page).getByText("Former member")).toHaveCount(0);
  await expect(chatOf(page).getByText(/Someone is typing/)).toHaveCount(0);
}

test("two seated guests chat beside the Royalty Table; a guest without a Seat reads along", async ({
  browser,
}) => {
  const slug = newRoomSlug();
  const [north, east] = await guests(browser, 2);

  if (north === undefined || east === undefined) {
    throw new Error("no guests");
  }

  await north.goto(`royalty/m/${slug}`);
  await north.getByRole("button", { name: "Take a seat" }).click();
  await expect(messageOf(north)).toBeEnabled();

  await east.goto(`royalty/m/${slug}`);

  // Watching, not seated: the chat reads along, its input says why it's off.
  await expect(messageOf(east)).toBeDisabled();
  await expect(chatOf(east).getByText(/Take a Seat to chat/)).toBeVisible();

  await messageOf(north).fill("good luck, table");
  await chatOf(north).getByRole("button", { name: "Send" }).click();

  await expect(lineOf(east, "good luck, table")).toContainText("North");
  await expect(lineOf(north, "good luck, table")).toContainText("North");
  await expectNoSeriousA11yViolations(east, "guest Royalty Room chat, watching");

  await east.getByRole("button", { name: "Take a seat" }).click();
  await expect(messageOf(east)).toBeEnabled();

  await messageOf(east).fill("gg");

  await expect(chatOf(north).getByText("East is typing…")).toBeVisible();

  await chatOf(east).getByRole("button", { name: "Send" }).click();

  await expect(lineOf(north, "gg")).toContainText("East");

  // East stands up: their old message keeps their Seat name.
  await chooseGameAction(east, "Leave seat");
  await expect(messageOf(east)).toBeDisabled();
  await expect(lineOf(north, "gg")).toContainText("East");
  await expect(lineOf(east, "gg")).toContainText("East");

  for (const page of [north, east]) {
    await expectNoUnnamedSenders(page);
  }

  // The Game still takes its own intents over the same socket.
  await north.getByRole("button", { name: "Deal the first Game" }).click();
  await expect(north.getByText("Game 1")).toBeVisible();

  await Promise.all([north.context().close(), east.context().close()]);
});

test("a guest who arrives after another has left sees that guest's messages by their Seat", async ({
  browser,
}) => {
  const slug = newRoomSlug();
  const [north, east] = await guests(browser, 2);

  if (north === undefined || east === undefined) {
    throw new Error("no guests");
  }

  for (const page of [north, east]) {
    await page.goto(`royalty/m/${slug}`);
    await page.getByRole("button", { name: "Take a seat" }).click();
    await expect(messageOf(page)).toBeEnabled();
  }

  await messageOf(east).fill("see you all");
  await chatOf(east).getByRole("button", { name: "Send" }).click();
  await expect(lineOf(north, "see you all")).toContainText("East");

  // East stands up and goes before anyone else arrives.
  await chooseGameAction(east, "Leave seat");
  await expect(messageOf(east)).toBeDisabled();
  await east.context().close();

  const [late] = await guests(browser, 1);

  if (late === undefined) {
    throw new Error("no guest");
  }

  await late.goto(`royalty/m/${slug}`);

  await expect(lineOf(late, "see you all")).toContainText("East");
  await expectNoUnnamedSenders(late);

  await Promise.all([north.context().close(), late.context().close()]);
});
