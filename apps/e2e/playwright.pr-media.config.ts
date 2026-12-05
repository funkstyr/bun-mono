import { defineConfig, devices } from "@playwright/test";

import { roomsStack, ROOMS_SITE_URL } from "./rooms-stack";
import { webStack } from "./web-stack";

// `bun pr-media` (scripts/pr-media.ts): every @pr-media spec on a phone, once
// light and once dark. Specs record their own video and screenshots through
// tests/pr-media/media.ts. The rooms servers start (the rooms site is a full
// static build, so solo games run there too), and the signed-in app's `vite
// dev` for the dev-only pages (Royalty Watch).
// `bun pr-media --grep <pattern>` narrows the capture to the @pr-media specs
// whose title also matches.
const only = process.env["PR_MEDIA_GREP"] ?? "";

export default defineConfig({
  testDir: "./tests",
  grep: only === "" ? /@pr-media/ : new RegExp(`^(?=.*@pr-media)(?=.*(?:${only}))`, "i"),
  fullyParallel: true,
  retries: 0,
  reporter: "list",
  use: { baseURL: ROOMS_SITE_URL, trace: "off" },
  projects: [
    { name: "pr-media-light", use: { ...devices["Desktop Chrome"], colorScheme: "light" } },
    { name: "pr-media-dark", use: { ...devices["Desktop Chrome"], colorScheme: "dark" } },
  ],
  webServer: [...roomsStack, ...webStack],
});
