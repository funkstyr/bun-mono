import type { Locator, Page } from "@playwright/test";

// The one-line ticker at the top of a phone's dock: the newest play, pass or chat line and the
// unread chat count. It opens the Log/Chat sheet ("Play log" solo, "Log and chat" with chat).
export function logTicker(page: Page): Locator {
  return page.getByRole("button", { name: /^Log/ });
}
