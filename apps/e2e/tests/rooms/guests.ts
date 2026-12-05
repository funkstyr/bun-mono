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
export async function takeTurn(page: Page): Promise<void> {
  const pass = page.getByRole("button", { name: "Pass", exact: true });

  if (await pass.isEnabled()) {
    await pass.click();

    return;
  }

  const hand = page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option");

  await hand.and(page.locator(':not([aria-disabled="true"])')).first().click();
  await page.getByRole("button", { name: "Play single", exact: true }).click();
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

// Plays a seated guest's part in the tribute until the next Game is dealt:
// asks for the first card it may when it's their ask, returns the first cards
// it may when it's their return. Bots ask and return on their own.
export async function playTributeUntilDealt(page: Page, until: number): Promise<void> {
  const hand = page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option");

  if ((await hand.count()) === 13 && !(await page.getByText(/ tribute$/).isVisible())) {
    return;
  }

  if (Date.now() > until) {
    throw new Error("the tribute didn't end in time");
  }

  const ask = page.getByRole("button", { name: /^Ask for / }).and(page.locator(":enabled"));
  const ranks = page.getByRole("group", { name: "Rank to ask for" });

  if ((await ask.count()) > 0) {
    await ask.first().click();
  } else if (await ranks.isVisible()) {
    await askByRankAndSuit(page);
  } else if (await page.getByRole("listbox", { name: /^Cards to return/ }).isVisible()) {
    await returnCards(page);
  }

  await page.waitForTimeout(STEP_MS);

  return playTributeUntilDealt(page, until);
}

// A phone's asker (below 640px of game area): a rank worth asking for, then a suit.
async function askByRankAndSuit(page: Page): Promise<void> {
  const enabled = page.locator(":enabled");

  await page
    .getByRole("group", { name: "Rank to ask for" })
    .getByRole("button")
    .and(enabled)
    .first()
    .click();
  await page
    .getByRole("button", { name: /^Ask for / })
    .and(enabled)
    .first()
    .click();
}

// Picks cards from the fan (the ones just received can't go back) until "Return N" is enabled.
async function returnCards(page: Page): Promise<void> {
  const options = page
    .getByRole("listbox", { name: /^Cards to return/ })
    .getByRole("option")
    .and(page.locator(':not([aria-disabled="true"])'));

  const submit = page.getByRole("button", { name: /^Return \d/ });

  for (let n = 0; n < 2 && !(await submit.isEnabled()); n++) {
    // On its uncovered strip, at its left edge: the next card in the fan lies on the rest.
    await options.nth(n).click({ position: { x: 6, y: 24 } });
  }

  await submit.click();
}
