import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { WEB_URL } from "../../web-stack";
import { newUser, open, signUp } from "../../web-tests/users";
import { expectNoSeriousA11yViolations, settleAnimations } from "../a11y";
import { logTicker } from "../royalty/log-sheet";
import { expectTapTargets, testInEachTheme } from "./layout";

// Chat in a Royalty Room needs a signed-in Member, so this phone spec runs
// against the signed-in app (the `web` stack) rather than the static site.
test.use({ baseURL: WEB_URL });

// Scoped to the page's `main`: `vite dev` also renders the closed router
// devtools panel off-screen, which the whole-page check would count.
async function expectNoOverflow(page: Page) {
  const overflow = await page.locator("main").evaluate((main) => {
    const width = document.documentElement.clientWidth;

    return [main, ...main.querySelectorAll<HTMLElement>("*")].flatMap((el) =>
      el.getBoundingClientRect().right > width + 1
        ? [`${el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 30)}"`]
        : [],
    );
  });

  expect(overflow, "content wider than the viewport on the Royalty Room").toEqual([]);
}

// On a phone a Room's chat is the Chat tab of the Log/Chat sheet over the Table: the ticker counts
// others' messages until the tab shows them, and the dock stays usable while it's open.
testInEachTheme("a Royalty Room's chat is a tab of the phone's Log/Chat sheet", async (page) => {
  // Two sign-ups against `vite dev`.
  test.setTimeout(90_000);

  await signUp(page, newUser("Phone"));
  await open(page, "/royalty/m");
  await page.getByRole("button", { name: "Open a Room" }).click();
  await expect(page).toHaveURL(/\/royalty\/m\/[^/]+$/);

  // A second Member, on a wide screen, chats beside the Table.
  const friendContext = await page
    .context()
    .browser()
    ?.newContext({ viewport: { width: 1280, height: 800 } });

  const friend = await friendContext?.newPage();

  if (!friend || !friendContext) {
    throw new Error("no second browser context");
  }

  await signUp(friend, newUser("Friend"));
  await open(friend, page.url());

  const friendChat = friend.getByRole("region", { name: "Room chat" });

  await friendChat.getByLabel("Message", { exact: true }).fill("hi from the big screen");
  await friendChat.getByRole("button", { name: "Send" }).click();

  // The ticker shows the line and counts it unread; the sheet opens on the Log tab, which reads
  // nothing.
  await expect(logTicker(page)).toContainText("hi from the big screen");
  await expect(logTicker(page)).toContainText(/1\s*unread/);

  await logTicker(page).click();

  const sheet = page.getByRole("dialog", { name: "Log and chat" });

  await expect(sheet).toBeVisible();
  await expect(logTicker(page)).toContainText(/1\s*unread/);

  await sheet.getByRole("tab", { name: /^Chat/ }).click();
  await settleAnimations(page);

  await expect(sheet.getByText("hi from the big screen")).toBeVisible();
  await expect(logTicker(page)).not.toContainText("unread");

  await sheet.getByLabel("Message", { exact: true }).fill("hello from a phone");

  await expectNoOverflow(page);
  await expectTapTargets(sheet, "the Chat tab");
  await expectNoSeriousA11yViolations(page, "the Chat tab");

  await sheet.getByRole("button", { name: "Send" }).click();

  await expect(sheet.getByText("hello from a phone")).toBeVisible();
  await expect(friendChat.getByText("hello from a phone")).toBeVisible();

  // The dock stays usable with the sheet open: the host sits down and deals from it.
  await page.getByRole("button", { name: "Take a seat" }).click();
  await page.getByRole("button", { name: "Deal the first Game" }).click();
  await expect(page.getByRole("listbox", { name: /^Your hand/ })).toBeVisible();
  await expect(sheet).toBeVisible();

  await friendContext.close();
});
