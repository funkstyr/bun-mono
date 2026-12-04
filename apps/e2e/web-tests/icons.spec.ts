import { expect, test } from "@playwright/test";

// The web app serves the same icons as apps/static, linked root-relative so a
// deep route doesn't ask for `/royalty/m/favicon.png` (#169, #194).
const ICON_LINKS = [
  { rel: "icon", file: "/favicon.png" },
  { rel: "apple-touch-icon", file: "/pwa-icon.svg" },
  { rel: "mask-icon", file: "/pwa-icon.svg" },
];

// Home, and a Room page two segments down (watching needs no session).
const PATHS = ["/", "/royalty/m/e2e-icons"];

for (const path of PATHS) {
  test(`icon links resolve from the site root on ${path}`, async ({ page, baseURL }) => {
    const failedIcons: Array<string> = [];

    page.on("response", (response) => {
      if (/\.(png|svg)$/.test(new URL(response.url()).pathname) && !response.ok()) {
        failedIcons.push(`${response.status()} ${response.url()}`);
      }
    });

    await page.goto(path, { waitUntil: "load" });

    for (const { rel, file } of ICON_LINKS) {
      const href = await page
        .locator(`link[rel="${rel}"]`)
        .evaluate((link: HTMLLinkElement) => link.href);

      expect(href, rel).toBe(new URL(file, baseURL).href);

      const response = await page.request.get(href);

      expect(response.status(), `${rel} ${href}`).toBe(200);
      // A SPA fallback answers 200 with HTML; the icon must be an image.
      expect(response.headers()["content-type"], `${rel} ${href}`).toMatch(/^image\//);
    }

    expect(failedIcons).toEqual([]);
  });
}
