import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { recordViewTransitions, viewTransitions } from "../motion/view-transitions";
import { logTicker } from "../royalty/log-sheet";
import { askOnPhone, cardsTheTargetHolds, returnFromFan } from "../royalty/solo-tribute";

const TURN_MS = 20_000;

// A whole Game of bots and a Player who passes when allowed and leads a single otherwise.
const GAME_MS = 150_000;

function hand(page: Page): Locator {
  return page.getByRole("listbox", { name: /^Your hand/ }).getByRole("option");
}

function playable(page: Page): Locator {
  return hand(page).and(page.locator(':not([aria-disabled="true"])'));
}

function passButton(page: Page): Locator {
  return page.getByRole("button", { name: "Pass", exact: true });
}

function yourTurn(page: Page): Locator {
  return page.getByText("Your turn", { exact: true });
}

function results(page: Page): Locator {
  return page.getByRole("dialog", { name: "Game over" });
}

// Under reduced motion a sheet may still fade (ui-sdk's Drawer crossfades instead of sliding, as
// PRD #228 allows), as long as it's quick.
const FADE_MAX_MS = 200;

// Keyframe members that aren't animated properties.
const KEYFRAME_META = ["composite", "computedOffset", "easing", "offset"];

// Each running animation that could hold a control up, as "<name> <ms>ms [properties] on
// <element>": anything longer than the reduced-motion clamp (0.01ms) except a quick fade, one
// that animates only opacity and custom properties. Reduced motion leaves none.
function motionInFlight(page: Page): Promise<Array<string>> {
  return page.evaluate(
    ({ fadeMax, meta }) =>
      document.getAnimations().flatMap((animation) => {
        const effect = animation.effect;
        const ms = Number(effect?.getComputedTiming().duration ?? 0);

        if (animation.playState !== "running" || ms <= 1) {
          return [];
        }

        const properties =
          effect instanceof KeyframeEffect
            ? [...new Set(effect.getKeyframes().flatMap((frame) => Object.keys(frame)))].filter(
                (key) => !meta.includes(key),
              )
            : [];

        const fade = properties.every((key) => key === "opacity" || key.startsWith("--"));

        if (fade && ms <= fadeMax) {
          return [];
        }

        const name =
          animation instanceof CSSAnimation
            ? animation.animationName
            : animation instanceof CSSTransition
              ? animation.transitionProperty
              : animation.id;

        const target = effect instanceof KeyframeEffect ? effect.target : null;

        return [
          `${name} ${ms}ms [${properties.join()}] on ${target?.outerHTML.slice(0, 80) ?? "?"}`,
        ];
      }),
    { fadeMax: FADE_MAX_MS, meta: KEYFRAME_META },
  );
}

async function expectStill(page: Page, context: string): Promise<void> {
  expect(await motionInFlight(page), `animations running on ${context}`).toEqual([]);
}

// Frames to watch a sheet over as it opens: past a 150ms fade at 60fps.
const WATCH_FRAMES = 12;

// Fails if `target` slides: over its first frames it may be drawn, then placed where it rests
// (ui-sdk sets a sheet's resting height a frame or so after it opens), but never shows in
// between. A slide passes through many places; this allows two.
async function expectInPlace(target: Locator, context: string): Promise<void> {
  const places = await target.evaluate(async (el, count) => {
    const seen: Array<number> = [];

    for (let frame = 0; frame < count; frame++) {
      seen.push(Math.round(el.getBoundingClientRect().top));

      await new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
    }

    return seen;
  }, WATCH_FRAMES);

  expect(new Set(places).size, `${context} slid through ${places.join(", ")}`).toBeLessThanOrEqual(
    2,
  );
}

// The Player's turn: pass when allowed, else lead the first card as a single.
async function passOrLead(page: Page): Promise<void> {
  if (await passButton(page).isEnabled()) {
    await passButton(page).click();

    return;
  }

  await playable(page).first().click();
  await page.getByRole("button", { name: "Play single", exact: true }).click();
}

// The places that ask in the next Tribute: whose tribute it is, and how many cards it takes.
const ASKER = new Map<string, { role: "king" | "queen"; asks: number }>([
  ["King", { role: "king", asks: 2 }],
  ["Queen", { role: "queen", asks: 1 }],
]);

// The Player's part of the Tribute the place they finished in gives them: the King asks the Joker
// for 2 and returns 2, the Queen asks the 3rd for 1 and returns 1 (asking sure hits, read from
// the save); 3rd and Joker only watch.
async function playTribute(page: Page, place: string): Promise<void> {
  const part = ASKER.get(place);

  if (part === undefined) {
    return;
  }

  const picker = page.getByRole("region", { name: "Ask for a card" });

  await expect(picker).toBeVisible({ timeout: TURN_MS });
  await expectStill(page, "the Tribute picker");

  const { role, asks } = part;
  const cards = (await cardsTheTargetHolds(page, role)).slice(0, asks);

  for (const card of cards) {
    const before = await hand(page).count();

    await askOnPhone(page, card);

    // A hit lands in your hand at once: no card flying between Seats.
    await expect(hand(page)).toHaveCount(before + 1);
    await expectStill(page, `the hit of ${card}`);
  }

  await returnFromFan(page, asks);
}

// PRD #228: with reduced motion on, a whole solo Game on a phone plays to its results and on into
// the next deal without waiting on any animation. No view transition starts (route, play,
// won Trick, Tribute hit), nothing runs longer than the reduced-motion clamp at each state, and
// the dock, the Log sheet, the results sheet and the Tribute picker are each there to use.
test("a whole solo Game under reduced motion: nothing waits on an animation", async ({ page }) => {
  test.setTimeout(GAME_MS + 60_000);

  await recordViewTransitions(page);
  await page.goto("royalty");

  // The dock: the whole hand and Pass/Play on the first screen.
  await expect(hand(page)).toHaveCount(13);
  await expect(passButton(page)).toBeInViewport();
  await expect(hand(page).last()).toBeInViewport();
  await expectStill(page, "the deal");

  // The Log sheet: opens over the Table with the dock still in reach, and closes on Escape.
  await logTicker(page).click();

  const sheet = page.getByRole("dialog", { name: "Play log" });

  await expect(sheet).toBeVisible();
  await expectStill(page, "the Log sheet");
  await expectInPlace(sheet, "the Log sheet");
  await expect(passButton(page)).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  // Play the Game out: every one of the Player's turns, until the results sheet.
  let turns = 0;

  await expect
    .poll(
      async () => {
        if (await results(page).isVisible()) {
          return true;
        }

        if (await yourTurn(page).isVisible()) {
          await passOrLead(page);
          await expectStill(page, `the Player's turn ${turns}`);

          turns += 1;
        }

        return false;
      },
      { timeout: GAME_MS, intervals: [100] },
    )
    .toBe(true);

  expect(turns, "the Player took turns").toBeGreaterThan(0);

  // The results sheet: up at once, Next game ready.
  await expectStill(page, "the results sheet");
  await expectInPlace(results(page), "the results sheet");

  const place = (await results(page).locator('[aria-current="true"]').textContent()) ?? "";
  const finished = /King|Queen|3rd|Joker/.exec(place)?.[0] ?? "";

  expect(finished, `the Player's row reads "${place}"`).not.toBe("");
  test.info().annotations.push({ type: "finished", description: finished });

  await results(page).getByRole("button", { name: "Next game" }).click();
  await expect(results(page)).toBeHidden();

  // The Tribute, then the next deal.
  await playTribute(page, finished);
  await expect(page.getByText(/ tribute$/)).toBeHidden({ timeout: TURN_MS });
  await expect(hand(page)).toHaveCount(13);
  await expectStill(page, "the next deal");

  expect(await viewTransitions(page), "view transitions started").toEqual([]);
});
