# apps/e2e

Playwright end-to-end suite, four projects:

- **`chromium`** — `tests/` except `tests/rooms` and `tests/phone`, against the **`apps/static` preview server** (port 4173, base path `/projects/`).
- **`phone`** — `tests/phone/`, the same static preview in Chromium as a 375px-wide touch phone (`isMobile`, `hasTouch`: a coarse pointer, so core-ui's 44px targets apply).
- **`rooms`** — `tests/rooms/`, guest Rooms against a local rooms-worker (`wrangler dev` on 8788) and a second static build pointed at it (port 4174).
- **`web`** — `web-tests/`, the signed-in app: `apps/server` (port 3100) + `apps/web` in `vite dev` (port 3101) against a throwaway SQLite file. Set up in `web-stack.ts`.

## Layout

```
tests/
├── idle-rpg/       # away.spec.ts (Offline Progress + Away Summary via page.clock), woodcutting.spec.ts (chop oak; a smithed axe speeds it up)
├── phone/          # 375px layouts, light + dark: home (44px Open links), royalty, royalty-chat (signed-in app, `baseURL` WEB_URL), idle-rpg, tic-tac-toe, workout-timer specs; layout.ts helpers
├── royalty/        # happy-path.spec.ts, watch.spec.ts
├── rooms/          # Multiplayer against a local rooms-worker: tic-tac-toe.spec.ts, royalty.spec.ts, royalty-close.spec.ts (host closes, session summary, 375px light + dark); guests.ts helpers
├── static/         # icons.spec.ts: icon links resolve to the base path on a deep route
├── tic-tac-toe/    # happy-path.spec.ts
├── workout-timer/  # happy-path.spec.ts
├── a11y-themes.spec.ts # Every top-level page (and Idle RPG refusals) scanned in light and dark
└── a11y.ts         # expectNoSeriousA11yViolations: axe scan helper; settleAnimations
web-tests/
├── users.ts        # newUser (unique per call), open (waits for hydration), signUp, signIn
├── auth.spec.ts    # sign up → sign out → sign in
├── account.spec.ts # display name (header refreshes in place; taken username), password, revoke another session
├── chat.spec.ts    # two signed-in users chat in a Room
├── a11y-themes.spec.ts # Signed-out and signed-in pages scanned in light and dark
├── icons.spec.ts   # favicon and icons resolve from the site root on / and a deep route
└── royalty-chat.spec.ts # two signed-in Players chat beside a Royalty Table (typing too)
web-stack.ts        # webServer entries + env for the `web` project; tees web's dev log to tmp/web-dev.log
web-dev-log.ts      # globalTeardown: fails the run on CommonJS evaluated as ESM in that log
```

Specs find controls by role and name ("Create set", "Active Seconds", `radio` "Easy", the `listbox` "Your hand"): when a control is renamed for the ui-sdk agent bridge, update the spec in the same change.

A new top-level page goes in the `a11y-themes.spec.ts` list of its project (static or web), which scans it with `colorScheme` light and dark. Each spec calls `expectNoSeriousA11yViolations(page, "<screen>")` at its key screens (after content renders; dialogs while open). It fails on serious/critical axe violations. Fix the UI; if a fix is out of scope, pass `exclude: [{ rule, selector, reason }]` for that one node with a follow-up issue in the reason, never a whole rule.

A UI fix that only shows at phone width gets a `tests/phone` spec: `testInEachTheme` runs it light and dark, `expectNoHorizontalOverflow` and `expectTapTargets(scope)` (every visible control at least 44px) guard the layout.

## Commands

| Command                        | Purpose                       |
| ------------------------------ | ----------------------------- |
| `bun e2e`                      | Run the suite (root shortcut) |
| `bun --filter e2e test:e2e`    | Same, scoped via Turbo        |
| `bun --filter e2e test:e2e:ui` | Open the Playwright UI runner |

## Gotchas

- `playwright.config.ts` starts the static app via `bun --cwd=../static run serve`; CI requires a built `static` bundle, and `web` needs the server's and web app's workspace packages built (`turbo` makes `static#build`, `server#build`, `web#build`, and the room-server/room-protocol builds the worker bundles, `test:e2e` dependencies).
- baseURL is `http://localhost:4173/projects/` (`chromium`), `http://localhost:4174/projects/` (`rooms`) or `http://localhost:3101` (`web`) — relative paths in specs are resolved against it.
- `web` deletes and re-migrates `apps/e2e/tmp/web-e2e.db` (gitignored) on every run via `@projects/db`'s `db:migrate`, with a fresh random `BETTER_AUTH_SECRET`. Every var in `@projects/env/server` is set in `web-stack.ts` (dotenv never overrides a set var), so a developer's `apps/server/.env` can't redirect it. Its servers are never reused: stop anything on 3100/3101 first.
- The run fails in global teardown if `apps/web`'s dev server logged `module is not defined` (or `require`/`exports`/…): a CommonJS dependency inlined by `ssr.noExternal: true` (#196). The page still answers 200, so only the log shows it. Add the named package to `DEV_SSR_COMMON_JS` in `apps/web/vite.config.ts` (dev-only `ssr.external`; the build bundles it).
- `web` specs make a new user per test (`newUser`) and use extra `browser.newContext()`s for second devices or second users.
- After a full page load in `web`, go through `open(page, path)`: SSR paints controls before React hydrates them, and an early fill or click is lost.
- Every project's servers start for any run (Playwright's `webServer` is global); `--project chromium` still boots the `rooms` and `web` servers.
- `rooms` runs against a second static build (`apps/static/dist-rooms`, gitignored) on :4174, built with `VITE_ROOM_HOST=http://localhost:8788`, and `wrangler dev` on :8788 with `ALLOWED_ORIGINS` set to that site. Both servers are local: nothing reaches the deployed worker or its Lobby. Run one project with `bunx playwright test --project=rooms`.
- The second static preview passes `--bypass-lock`: Vite 8 allows one `vite preview` per project otherwise.
- Each `rooms` spec uses a fresh slug (`newRoomSlug()`) and one browser context per guest (each its own guest secret). `playUntilGameEnds` plays seated guests' turns (pass when allowed, else lead the first card) until "Next Game starting…".
- Tests run **fully in parallel** locally; CI uses 2 workers with 2 retries, in the `mcr.microsoft.com/playwright` image (keep its tag on the catalog's `@playwright/test` version).
- Time-driven flows (workout-timer phases) use `page.clock.install()` before `goto` and `page.clock.runFor(ms)` to advance — never wait on real wall-clock time.
- Reports land in `playwright-report/` and traces in `test-results/` — both gitignored and in `permissions.deny`. With `CI` set, Playwright also writes `playwright-results.json` (gitignored), which `scripts/e2e-report.ts` turns into the failed and flaky tests of the PR quality report.
