import { expect, test } from "@playwright/test";

import { WEB_URL } from "../../web-stack";
import { newUser, open, signUp } from "../../web-tests/users";
import { expectTapTargets, testInEachTheme } from "./layout";

// Chat in a Royalty Room needs a signed-in Member, so this phone spec runs
// against the signed-in app (the `web` stack) rather than the static site.
test.use({ baseURL: WEB_URL });

testInEachTheme("a Royalty Room's chat fits a phone under the Table", async (page) => {
  await signUp(page, newUser("Phone"));
  await open(page, "/royalty/m");
  await page.getByRole("button", { name: "Open a Room" }).click();
  await expect(page).toHaveURL(/\/royalty\/m\/[^/]+$/);

  const chat = page.getByRole("region", { name: "Room chat" });
  const send = chat.getByRole("button", { name: "Send" });

  await chat.scrollIntoViewIfNeeded();
  await chat.getByLabel("Message", { exact: true }).fill("hello from a phone");

  // Scoped to the page's `main`: `vite dev` also renders the closed router
  // devtools panel off-screen, which the whole-page check would count.
  const overflow = await page.locator("main").evaluate((main) => {
    const width = document.documentElement.clientWidth;

    return [main, ...main.querySelectorAll<HTMLElement>("*")].flatMap((el) =>
      el.getBoundingClientRect().right > width + 1
        ? [`${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 30)}"`]
        : [],
    );
  });

  expect(overflow, "content wider than the viewport on the Royalty Room").toEqual([]);
  await expectTapTargets(chat, "Room chat");

  await send.click();

  await expect(chat.getByText("hello from a phone")).toBeVisible();
});
