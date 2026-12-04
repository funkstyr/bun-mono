import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { expectNoSeriousA11yViolations } from "../a11y";
import { guests, newRoomSlug } from "./guests";

const chatOf = (page: Page) => page.getByRole("region", { name: "Room chat" });

const messageOf = (page: Page) => chatOf(page).getByLabel("Message", { exact: true });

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

  await expect(chatOf(east).getByText("good luck, table")).toBeVisible();
  await expectNoSeriousA11yViolations(east, "guest Royalty Room chat, watching");

  await east.getByRole("button", { name: "Take a seat" }).click();
  await expect(messageOf(east)).toBeEnabled();

  await messageOf(east).fill("gg");

  await expect(chatOf(north).getByText(/is typing…/)).toBeVisible();

  await chatOf(east).getByRole("button", { name: "Send" }).click();

  await expect(chatOf(north).getByText("gg", { exact: true })).toBeVisible();

  // The Game still takes its own intents over the same socket.
  await north.getByRole("button", { name: "Deal the first Game" }).click();
  await expect(north.getByText("Game 1")).toBeVisible();

  await Promise.all([north.context().close(), east.context().close()]);
});
