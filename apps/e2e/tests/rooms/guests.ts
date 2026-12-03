import type { Browser, Page } from "@playwright/test";

// A fresh Room per test, so parallel runs never share one.
export function newRoomSlug(): string {
  return `e2e${crypto.randomUUID().replaceAll("-", "").slice(0, 20)}`;
}

// Each guest is a separate browser context: its own guest secret.
export async function guests(browser: Browser, count: number): Promise<Array<Page>> {
  return Promise.all(
    Array.from({ length: count }, async () => (await browser.newContext()).newPage()),
  );
}

const STEP_MS = 150;

// Plays one turn for a seated guest: pass when allowed, else lead the
// first card (any single is legal when leading).
async function takeTurn(page: Page): Promise<void> {
  const pass = page.getByRole("button", { name: "Pass", exact: true });

  if (await pass.isEnabled()) {
    await pass.click();

    return;
  }

  const hand = page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option");

  await hand.and(page.locator(':not([aria-disabled="true"])')).first().click();
  await page.getByRole("button", { name: "Play cards", exact: true }).click();
}

// Plays the seated guests' turns until the Game ends ("Next Game
// starting…"); bots play the other Seats on their own.
export async function playUntilGameEnds(seated: ReadonlyArray<Page>, until: number): Promise<void> {
  const ended = await seated[0]?.getByText("Next Game starting…").isVisible();

  if (ended === true) {
    return;
  }

  if (Date.now() > until) {
    throw new Error("the Game didn't end in time");
  }

  const turns = await Promise.all(
    seated.map(async (page) => ((await page.getByText("Your turn").isVisible()) ? page : null)),
  );

  await Promise.all(turns.map((page) => (page === null ? null : takeTurn(page))));
  await seated[0]?.waitForTimeout(STEP_MS);

  return playUntilGameEnds(seated, until);
}
