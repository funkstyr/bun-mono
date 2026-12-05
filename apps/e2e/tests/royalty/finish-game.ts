import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

type Place = "king" | "queen" | "third" | "joker";

const PLACE_INDEX: Record<Place, number> = { king: 0, queen: 1, third: 2, joker: 3 };

const SESSION_KEY = "royalty:session";

// Ends the solo Game on the page with the Player in `place`: rewrites the saved Session's
// finishing order (what decides a Game) and reloads, so the results come up as at the end of
// a played-out Game, in seconds. The rewrite lands before the app starts, so a bot's move
// saved meanwhile can't overwrite it. Bots then wait on the Player's Next game.
export async function finishSoloGame(page: Page, place: Place): Promise<void> {
  await expect(page.getByRole("listbox", { name: /^Your hand/ })).toBeVisible();

  const saved = await page.evaluate((key) => window.localStorage.getItem(key), SESSION_KEY);
  const human = Number(/"humanSeat":(\d)/.exec(saved ?? "")?.[1]);

  if (saved === null || Number.isNaN(human)) {
    throw new Error("no saved Royalty Session with a Player");
  }

  const others = [0, 1, 2, 3].filter((seat) => seat !== human);
  const index = PLACE_INDEX[place];
  const order = [...others.slice(0, index), human, ...others.slice(index)].slice(0, 3);

  const finished = saved.replace(
    /"finishingOrder":\[[^\]]*\]/,
    `"finishingOrder":${JSON.stringify(order)}`,
  );

  const once = `finish-game-${crypto.randomUUID()}`;

  await page.addInitScript(
    ({ key, value, flag }) => {
      if (window.sessionStorage.getItem(flag) === null) {
        window.sessionStorage.setItem(flag, "done");
        window.localStorage.setItem(key, value);
      }
    },
    { key: SESSION_KEY, value: finished, flag: once },
  );

  await page.reload();
}
