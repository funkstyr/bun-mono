import type { Page } from "@playwright/test";

const SESSION_KEY = "royalty:session";

// Makes it the Player's turn to lead: rewrites the saved Session's turn and Trick and reloads, as
// finishSoloGame does for a Game's end, so the flow needn't wait for a lead to come round.
export async function leadNow(page: Page): Promise<void> {
  const saved = await page.evaluate((key) => window.localStorage.getItem(key), SESSION_KEY);
  const human = /"humanSeat":(\d)/.exec(saved ?? "")?.[1];

  if (saved === null || human === undefined) {
    throw new Error("no saved Royalty Session with a Player");
  }

  const leading = saved
    .replace(/"turn":\d/, `"turn":${human}`)
    .replace(
      /"trick":\{"top":.*?,"lastPlayer":[^,]*,"passedThisTrick":\[[^\]]*\]\}/,
      '"trick":{"top":null,"lastPlayer":null,"passedThisTrick":[]}',
    );

  const once = `lead-now-${crypto.randomUUID()}`;

  await page.addInitScript(
    ({ key, value, flag }) => {
      if (window.sessionStorage.getItem(flag) === null) {
        window.sessionStorage.setItem(flag, "done");
        window.localStorage.setItem(key, value);
      }
    },
    { key: SESSION_KEY, value: leading, flag: once },
  );

  await page.reload();
}
