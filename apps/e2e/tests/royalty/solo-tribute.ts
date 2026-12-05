import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

const SESSION_KEY = "royalty:session";

const SUIT = { C: "♣", S: "♠", D: "♦", H: "♥" } as const;

const CARD = /\{"rank":"?(\w+)"?,"suit":"([CSDH])"\}/g;

// "A♥" for each card in a saved list of cards.
function cardTexts(json: string): Array<string> {
  return [...json.matchAll(CARD)].map(([, rank, suit]) => {
    const symbol = suit === "C" || suit === "S" || suit === "D" || suit === "H" ? SUIT[suit] : "";

    return `${rank ?? ""}${symbol}`;
  });
}

// Cards ("A♥") the target of `role`'s tribute still holds: what the solo Player, asking, can name
// for a sure hit. Read from the saved Session (its tribute's `role` entry and the next deal's
// hands), as finishSoloGame reads it, so a spec's asks never all miss.
export async function cardsTheTargetHolds(
  page: Page,
  role: "king" | "queen",
): Promise<Array<string>> {
  const saved = (await page.evaluate((key) => window.localStorage.getItem(key), SESSION_KEY)) ?? "";
  const tribute = saved.slice(saved.indexOf(`"${role}":{"asker"`));
  const target = Number(/"target":(\d)/.exec(tribute)?.[1]);
  const received = new Set(cardTexts(/"received":\[(.*?)\]/.exec(tribute)?.[1] ?? ""));

  const fresh = saved.slice(saved.indexOf('"fresh":{"players":['));

  const hands = [...fresh.matchAll(/\{"hand":\[(.*?)\]/g)].map(([, cards]) =>
    cardTexts(cards ?? ""),
  );

  const hand = hands[target];

  if (hand === undefined) {
    throw new Error("no saved Royalty Session in a tribute");
  }

  return hand.filter((card) => !received.has(card));
}

// One ask on a phone: the card's rank, then its suit.
export async function askOnPhone(page: Page, card: string): Promise<void> {
  const rank = card.slice(0, -1);

  await page
    .getByRole("group", { name: "Rank to ask for" })
    .getByRole("button", { name: rank, exact: true })
    .click();

  await page.getByRole("button", { name: `Ask for ${card}`, exact: true }).click();
}

// One ask on the 52-card grid.
export async function askOnGrid(page: Page, card: string): Promise<void> {
  await page.getByRole("button", { name: `Ask for ${card}`, exact: true }).click();
}

// Picks `count` cards from the fan (a card just received can't go back) and sends "Return N".
export async function returnFromFan(page: Page, count: number): Promise<void> {
  const fan = page.getByRole("listbox", { name: /^Cards to return/ });
  const returnable = fan.getByRole("option").and(page.locator(':not([aria-disabled="true"])'));

  await expect(fan).toBeVisible();

  // Each card is tapped on its uncovered strip, at its left edge (the next card lies on the rest).
  for (let n = 0; n < count; n++) {
    await returnable.nth(n).click({ position: { x: 6, y: 24 } });
  }

  await page.getByRole("button", { name: `Return ${count}`, exact: true }).click();
}
