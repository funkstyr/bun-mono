import { expect, test } from "@playwright/test";

// The PWA's notice once its service worker has cached the app: at the top of a phone's screen,
// gone by itself after about 4s, and shown once per install.
const NOTICE = "Ready to use offline.";
const SHOWN_KEY = "pwa:offline-ready-shown";
const DOCK_PX = 160;

test("the offline notice stays clear of the bottom of a game page and goes by itself", async ({
  page,
}) => {
  await page.goto("royalty");

  const notice = page.getByRole("region", { name: "Notifications" }).getByText(NOTICE);

  await expect(notice).toBeVisible({ timeout: 15_000 });

  const box = await page.getByRole("region", { name: "Notifications" }).boundingBox();
  const viewport = page.viewportSize();

  expect((box?.y ?? Infinity) + (box?.height ?? 0)).toBeLessThanOrEqual(
    (viewport?.height ?? 0) - DOCK_PX,
  );
  // On screen side to side too.
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? Infinity)).toBeLessThanOrEqual(viewport?.width ?? 0);
  expect(await page.evaluate((key) => localStorage.getItem(key), SHOWN_KEY)).not.toBeNull();

  // ~4s, with room for the exit transition.
  await expect(notice).toBeHidden({ timeout: 6000 });
});

test("an install that has shown the notice doesn't show it again", async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, "1"), SHOWN_KEY);
  await page.goto("royalty");

  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // offlineReady fires as the worker finishes installing; give it a moment to (not) show.
  await page.waitForTimeout(1500);

  await expect(page.getByRole("region", { name: "Notifications" })).toHaveCount(0);
});
