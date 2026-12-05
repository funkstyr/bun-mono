import type { Page } from "@playwright/test";

type Point = { x: number; y: number };

// One finger dragging from `from` by `dy` px (down when positive) in `steps` moves, sent as real
// touch input through the DevTools protocol (Playwright's touchscreen only taps).
export async function dragTouch(page: Page, from: Point, dy: number, steps = 8): Promise<void> {
  const cdp = await page.context().newCDPSession(page);

  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });

  for (let step = 1; step <= steps; step++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: from.x, y: from.y + (dy * step) / steps }],
    });
  }

  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}
