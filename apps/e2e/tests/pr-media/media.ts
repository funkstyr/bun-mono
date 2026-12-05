import type { Browser, BrowserContextOptions, Page, TestInfo } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { settleAnimations } from "../a11y";

// Where a capture lands (scripts/pr-media.ts reads it back); the layout is
// scripts/pr-media-files.ts's: <scheme>/<flow>/<NN-step>.png and <scheme>/<flow>.webm.
const OUT_DIR =
  process.env["PR_MEDIA_DIR"] ?? fileURLToPath(new URL("../../pr-media-out", import.meta.url));

// The PRD's audit phone; keep in step with PHONE_VIEWPORT in scripts/pr-media-comment.ts.
const VIEWPORT = { width: 390, height: 844 } as const;

export type MediaFlow = {
  // The recorded page; its screen is the flow's GIF.
  readonly page: Page;
  // Another person in the same flow (a second guest), on a phone but not recorded.
  readonly other: () => Promise<Page>;
  // Saves the recorded page's screen as the flow's next step.
  readonly snap: (step: string) => Promise<void>;
  // Closes every page and saves the recording.
  readonly finish: () => Promise<void>;
};

type Viewport = { readonly width: number; readonly height: number };

function phone(testInfo: TestInfo, viewport: Viewport): BrowserContextOptions {
  return {
    viewport,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: testInfo.project.use.colorScheme ?? "light",
  };
}

export async function recordFlow(
  browser: Browser,
  testInfo: TestInfo,
  flow: string,
  // Another screen than the audit phone held upright (the same phone on its side).
  viewport: Viewport = VIEWPORT,
): Promise<MediaFlow> {
  const scheme = testInfo.project.use.colorScheme ?? "light";
  const flowDir = join(OUT_DIR, scheme, flow);

  const context = await browser.newContext({
    ...phone(testInfo, viewport),
    recordVideo: { dir: testInfo.outputPath("video"), size: viewport },
  });

  const page = await context.newPage();
  const others: Array<Page> = [];

  let step = 0;

  await mkdir(flowDir, { recursive: true });

  return {
    page,
    other: async () => {
      const other = await (await browser.newContext(phone(testInfo, viewport))).newPage();

      others.push(other);

      return other;
    },
    snap: async (name) => {
      step += 1;

      // A dialog mid-fade would show half drawn.
      await settleAnimations(page);
      await page.screenshot({
        path: join(flowDir, `${String(step).padStart(2, "0")}-${name}.png`),
      });
    },
    finish: async () => {
      const video = page.video();

      await Promise.all([context, ...others.map((other) => other.context())].map((c) => c.close()));

      if (video !== null) {
        const dest = `${flowDir}.webm`;

        await mkdir(dirname(dest), { recursive: true });
        await video.saveAs(dest);
      }
    },
  };
}
