# apps/e2e

Playwright end-to-end suite, four projects (plus the `@pr-media` capture config, [below](#pr-media)). The ports below are the main checkout's; a git worktree gets its own (see [Ports](#ports)).

- **`chromium`** — `tests/` except `tests/rooms` and `tests/phone`, against the **`apps/static` preview server** (port 4173, base path `/projects/`).
- **`phone`** — `tests/phone/`, the same static preview in Chromium as a 375px-wide touch phone (`isMobile`, `hasTouch`: a coarse pointer, so core-ui's 44px targets apply).
- **`rooms`** — `tests/rooms/`, guest Rooms against a local rooms-worker (`wrangler dev` on 8788) and a second static build pointed at it (port 4174).
- **`web`** — `web-tests/`, the signed-in app: `apps/server` (port 3100) + `apps/web` in `vite dev` (port 3101) against a throwaway SQLite file. Set up in `web-stack.ts`.

## Layout

```
tests/
├── motion/        # route-transition.spec.ts (a page change is a `route` view transition from the motion tokens; none under reduced motion; navigates without the API); view-transitions.ts (recordViewTransitions: each transition's types and its animations, with durations and animated properties)
├── idle-rpg/       # away.spec.ts (Offline Progress + Away Summary via page.clock), woodcutting.spec.ts (chop oak; a smithed axe speeds it up)
├── phone/          # 375px layouts, light + dark: home (44px Open links), royalty (one header bar, Table ≥120px higher; Game actions sheet), offline-notice (top, ~4s, once per install), royalty-rules (Rules bottom sheet: close, Escape, swipe down; a drag in scrolled text scrolls it), royalty-results (solo results sheet: places, King confetti / Queen sparkle, Next game, closed early), royalty-dock (the phone Table at 375×740 and 390×844: strip, whole hand in one fan with 24×44 card strips, Pass/Play in the bottom 160px; your turn's one-row Quick select; a tapped card lifts and drops back), royalty-landscape (844×390: two columns, every card and Pass/Play on screen), royalty-motion (motion on: your play is a `royalty-play` view transition from the fan, a bot's from its Seat, by transform alone, and play goes on until a `royalty-trick-won`; the Seat to play pulses; reduced motion: no transition, the ring without the pulse), royalty-vibrate (the Vibrate switch in the Game actions: off, kept after a reload; a buzz when the turn comes back to you; none without `navigator.vibrate`), royalty-log-sheet (the play log as a sheet above the dock: Pass/Play and the hand uncovered and usable while open; Escape, a press on the Table, a swipe down), royalty-chat (signed-in app, `baseURL` WEB_URL: the Chat tab of the Log/Chat sheet, unread until it shows), royalty-watch (signed-in app's `vite dev`, Watch being dev-only: four Seats, the ticker docked, no hand; the Log sheet closes on Escape, a Table press, a swipe; a bot's play still flies from its Seat), royalty-tribute (the Tribute's banner, rank-then-suit picker with 44px targets and returns from the fan: the King's 2, the Queen's 1; the King's 15 cards in two rows of 24×44 strips), royalty-reduced-motion (a whole solo Game played out under reduced motion, into the Tribute and the next deal: no view transition, nothing but a quick fade running at the dock, the Log sheet, each turn, the results sheet and the Tribute picker, and the sheets drawn where they rest), royalty-tribute-motion (a hit flies by transform alone; none under reduced motion), royalty-one-screen (the rooms site: at 375×740 and 390×844 the page never scrolls, solo, in a solo Tribute and a seated Room; Play with friends online from ⋯ opens the Lobby; at 1024px the link stays under the Table), guest-royalty-chat and royalty-lobby (the rooms site, `baseURL` from `ports.ts`), idle-rpg, tic-tac-toe, workout-timer specs; layout.ts helpers
├── pr-media/       # @pr-media flows `bun pr-media` captures (skipped by `bun e2e`): royalty-solo.spec.ts, royalty-results.spec.ts, royalty-room.spec.ts, royalty-lobby.spec.ts, royalty-rules.spec.ts, route-transition.spec.ts, game-header.spec.ts (the phone header and ⋯, solo and a Room), royalty-landscape.spec.ts (844×390: solo and a seated Room), royalty-log-sheet.spec.ts (the ticker and Log sheet solo; chatting on your turn in a guest Room, while `GUEST_ROOM_CHAT` is on), royalty-fan.spec.ts (the fan; doubles lifted and played on a lead, set up through the save), royalty-motion.spec.ts (your play and a bot's, then a won Trick clearing; motion at quarter speed for the 8 fps GIFs); royalty-watch.spec.ts (Watch on a phone, from the web stack: Table, Log sheet, bots playing on); royalty-vibrate.spec.ts (the Vibrate switch off, then on); royalty-tribute.spec.ts (a full solo Tribute as the King: banner, rank then suit, a miss, a hit, Return 2 from the fan, the deal); royalty-one-screen.spec.ts (the phone Table scrolled to the bottom, solo and a seated Room, and the solo Game actions); royalty-walkthrough.spec.ts (PRD #228's closing walkthrough, solo and online: deal, play, results, Tribute, next deal; posted on #228 with `--pr 228 --label walkthrough --grep walkthrough`); media.ts (recordFlow: recorded phone page, upright unless given a viewport, snap, finish)
├── royalty/        # happy-path.spec.ts, watch.spec.ts, game-actions.spec.ts (wide: site header stays, actions in a ⋯ menu); wide-layout.spec.ts (1024px keeps the one-column Table beside the play log); finish-game.ts (finishSoloGame: ends the solo Game through the save, in a given place); lead-now.ts (leadNow: your turn to lead, through the save); log-sheet.ts (logTicker: the phone's ticker that opens the Log/Chat sheet); tribute-wide.spec.ts (1024px: the King asks on the 52-card grid, returns from the fan); solo-tribute.ts (cardsTheTargetHolds from the save, askOnPhone, askOnGrid, returnFromFan)
├── rooms/          # Multiplayer against a local rooms-worker: tic-tac-toe.spec.ts, royalty.spec.ts, royalty-close.spec.ts (host closes, session summary, 375px light + dark), royalty-chat.spec.ts (seated guests chat, a watching guest reads along), royalty-play-again.spec.ts (host plays again, guests follow, a latecomer too; 375px light + dark), royalty-results.spec.ts (results sheet: countdown, the deal closes it, closed early, a Spectator's view; 375px light + dark); royalty-dock.spec.ts (375px: a seated Player's strip, hand and docked Pass/Play; a Spectator's four Seats and docked Take a seat; light + dark); guests.ts helpers
├── static/         # icons.spec.ts: icon links resolve to the base path on a deep route
├── tic-tac-toe/    # happy-path.spec.ts
├── workout-timer/  # happy-path.spec.ts
├── game-actions.ts # openGameActions, chooseGameAction, expectGameAction, gameAction, allGameActions: a game header's ⋯ (sheet on a phone, menu wider)
├── touch.ts       # dragTouch: a one-finger drag as real touch input (CDP), for swipes
├── a11y-themes.spec.ts # Every top-level page (and Idle RPG refusals) scanned in light and dark
└── a11y.ts         # expectNoSeriousA11yViolations: axe scan helper; settleAnimations
web-tests/
├── users.ts        # newUser (unique per call), open (waits for hydration), signUp, signIn
├── auth.spec.ts    # sign up → sign out → sign in
├── account.spec.ts # display name (header refreshes in place; taken username), password, revoke another session
├── chat.spec.ts    # two signed-in users chat in a Room; messages name their senders and follow a rename, made away or live from another tab
├── a11y-themes.spec.ts # Signed-out and signed-in pages scanned in light and dark
├── icons.spec.ts   # favicon and icons resolve from the site root on / and a deep route
├── route-transition.spec.ts # the web host's page changes are `route` view transitions too
├── royalty-rules.spec.ts # Rules are a bottom sheet on a phone and a centred dialog on a wide screen
├── royalty-chat.spec.ts # two signed-in Players chat beside a Royalty Table (typing too)
└── royalty-play-again.spec.ts # a signed-in host plays again; a Member (takes a Seat) and a Spectator follow
web-stack.ts        # webServer entries + env for the `web` project; tees web's dev log to tmp/web-dev.log
rooms-stack.ts      # webServer entries for the `rooms` project and the @pr-media flows: local rooms-worker + rooms site
playwright.pr-media.config.ts # `bun pr-media`'s config: @pr-media specs, 390×844 phone, light + dark projects, the rooms and web servers
web-dev-log.ts      # globalTeardown: fails the run on CommonJS evaluated as ESM in that log
ports.ts            # e2ePorts: this checkout's ports (main checkout, worktree hash, or E2E_PORT_BASE)
ports.test.ts       # bun:test unit tests for the port derivation (`test:bun`, run by `bun run test`)
```

Every project runs with `reducedMotion: "reduce"` (the shared `use` in `playwright.config.ts`), so nothing waits on an animation. A spec about motion opts out with `test.use({ reducedMotion: "no-preference" })` (as `tests/motion/` does). `bun pr-media` captures with motion on.

Specs find controls by role and name ("Create set", "Active Seconds", `radio` "Easy", the `listbox` "Your hand"): when a control is renamed for the ui-sdk agent bridge, update the spec in the same change.

A new top-level page goes in the `a11y-themes.spec.ts` list of its project (static or web), which scans it with `colorScheme` light and dark. Each spec calls `expectNoSeriousA11yViolations(page, "<screen>")` at its key screens (after content renders; dialogs while open). It fails on serious/critical axe violations. Fix the UI; if a fix is out of scope, pass `exclude: [{ rule, selector, reason }]` for that one node with a follow-up issue in the reason, never a whole rule.

Game pages keep Rules, Restart, End session, Close Room, Leave seat (and Royalty's solo Play with friends online, with a Room backend) behind the header's Game actions (⋯): reach them with `tests/game-actions.ts` (`chooseGameAction(page, "Close Room")`), which handles both the phone's sheet of buttons and the wider menu of menu items.

A UI fix that only shows at phone width gets a `tests/phone` spec: `testInEachTheme` runs it light and dark, `expectNoHorizontalOverflow` (content in a sideways-scrolling box doesn't count; `expectNoOverflowInMain` on `vite dev` pages, whose router devtools sit off-screen) and `expectTapTargets(scope)` (every visible control at least 44px; a control inside a `<label>`, like a switch, is measured by its label) guard the layout; `expectOnScreen(targets)` and `expectInBottom(target, px)` check what must show without scrolling; `expectNoVerticalScroll(page)` that a one-screen page (the phone's Royalty Table) doesn't scroll at all. `expectFanStrips(listbox)` checks each card of an overlapping fan shows at least 24×44 (within its own row, when the fan takes two).

## PR media

`bun pr-media` (root; `--help`) puts phone screenshots and GIFs of UI flows in a PR (scripts/pr-media.ts):

1. Runs every spec tagged `@pr-media` with `playwright.pr-media.config.ts`: a 390×844 touch phone, once per project `pr-media-light` / `pr-media-dark`. The rooms servers start, so solo and online flows both work, and the web stack (`vite dev`) for dev-only pages like Royalty Watch; the static preview stays down. `--grep <pattern>` narrows it.
2. Each spec calls `recordFlow(browser, testInfo, "<flow>")` (`tests/pr-media/media.ts`): a recorded page, `other()` for extra guests (not recorded), `snap("<step>")` for each screenshot and `finish()` to save the recording. Files land in `pr-media-out/<scheme>/<flow>/NN-<step>.png` and `<scheme>/<flow>.webm` (gitignored).
3. Turns each recording into a GIF with `ffmpeg` (8 fps, 320px). Without ffmpeg on PATH it says how to install it and carries on: the set has screenshots and links the WebM recordings. Playwright's bundled ffmpeg can't write GIFs.
4. Commits the set to the orphan `pr-media` branch under `pr-<N>/<label>/` (from a temporary worktree; nothing else is touched) and posts or replaces one comment per label on PR #N, with images inline from `raw.githubusercontent.com` pinned to that commit. `--pr <N>` defaults to the current branch's PR; `--label` defaults to `after` (use `before` from the base branch); `--no-publish` only captures. A set over 25 MB is refused.

`bun pr-media:delete --pr <N>` removes a PR's folder; `--closed` removes every closed PR's or issue's. History keeps the files, so old comments still render.

`bun e2e` skips `@pr-media` specs (`grepInvert` in `playwright.config.ts`, and `chromium` ignores `tests/pr-media`). A new flow: a spec in `tests/pr-media/` with `{ tag: "@pr-media" }`, driving the UI as the other specs do (roles and names), one `snap` per state a reviewer should see.

## Ports

Every port the suite binds comes from `ports.ts`, so `bun e2e` can run in several git worktrees at once:

| Checkout                              | static | rooms site | rooms-worker | server | web    | wrangler inspector   |
| ------------------------------------- | ------ | ---------- | ------------ | ------ | ------ | -------------------- |
| Main (`.git` is a directory, or none) | 4173   | 4174       | 8788         | 3100   | 3101   | first free from 9229 |
| Worktree (`.git` is a file)           | base   | base+1     | base+2       | base+3 | base+4 | base+5               |
| `E2E_PORT_BASE=<n>` (any checkout)    | n      | n+1        | n+2          | n+3    | n+4    | n+5                  |

A worktree's base is an FNV-1a hash of its absolute path: one of 1000 ten-port slots from 20000 to 29990, below the OS ephemeral range. It is the same on every run. To see it, run `bun -e 'import { e2ePorts } from "./ports"; console.log(e2ePorts)'` from `apps/e2e`. If two worktrees hash to the same slot, or something else holds a port, set `E2E_PORT_BASE` (an integer from 1024 to 65530) in one of them: `E2E_PORT_BASE=31000 bun e2e`. Turbo passes it through.

No webServer is reused (`reuseExistingServer: false`, and every server binds a strict port). A busy port fails the run at startup instead of silently testing another checkout's servers. Stop a leftover `vite preview` or `wrangler dev` from an earlier run before starting a new one.

## Commands

| Command                        | Purpose                       |
| ------------------------------ | ----------------------------- |
| `bun e2e`                      | Run the suite (root shortcut) |
| `bun --filter e2e test:e2e`    | Same, scoped via Turbo        |
| `bun --filter e2e test:e2e:ui` | Open the Playwright UI runner |

## Gotchas

- `playwright.config.ts` starts the static app via `bun --cwd=../static run serve`; CI requires a built `static` bundle, and `web` needs the server's and web app's workspace packages built (`turbo` makes `static#build`, `server#build`, `web#build`, and the room-server/room-protocol builds the worker bundles, `test:e2e` dependencies).
- baseURL is the static port's `/projects/` (`chromium`, `phone`), the rooms site's `/projects/` (`rooms`) or `WEB_URL` (`web`) — relative paths in specs are resolved against it. Never hard-code a port in a spec: import `WEB_URL` from `web-stack.ts` or use `e2ePorts`.
- `web` deletes and re-migrates `apps/e2e/tmp/web-e2e.db` (gitignored) on every run via `@projects/db`'s `db:migrate`, with a fresh random `BETTER_AUTH_SECRET`. Every var in `@projects/env/server` is set in `web-stack.ts` (dotenv never overrides a set var), so a developer's `apps/server/.env` can't redirect it. Its servers are never reused: stop anything on its ports first.
- The run fails in global teardown if `apps/web`'s dev server logged `module is not defined` (or `require`/`exports`/…): a CommonJS dependency inlined by `ssr.noExternal: true` (#196). The page still answers 200, so only the log shows it. Add the named package to `DEV_SSR_COMMON_JS` in `apps/web/vite.config.ts` (dev-only `ssr.external`; the build bundles it).
- `web` specs make a new user per test (`newUser`) and use extra `browser.newContext()`s for second devices or second users.
- After a full page load in `web`, go through `open(page, path)`: SSR paints controls before React hydrates them, and an early fill or click is lost.
- Every project's servers start for any run (Playwright's `webServer` is global); `--project chromium` still boots the `rooms` and `web` servers. `E2E_PROJECTS=rooms` (comma-separated) runs only those projects and skips a stack none of them use: CI runs three such groups in parallel (`ci.yml`, `e2e-shard`).
- `rooms` runs against a second static build (`apps/static/dist-rooms`, gitignored) on the rooms site port (:4174 in the main checkout), built with `VITE_ROOM_HOST` set to `wrangler dev` on the rooms-worker port (:8788), which has `ALLOWED_ORIGINS` set to that site. Both servers are local: nothing reaches the deployed worker or its Lobby. Run one project with `bunx playwright test --project=rooms`.
- The second static preview passes `--bypass-lock`: Vite 8 allows one `vite preview` per project otherwise.
- Each `rooms` spec uses a fresh slug (`newRoomSlug()`) and one browser context per guest (each its own guest secret). `playTributeUntilDealt` asks (the grid, or rank then suit at 375px) and returns from the fan until the next deal. `playUntilGameEnds` plays seated guests' turns (pass when allowed, else lead the first card) until "Next Game starting…" (the countdown in the results sheet).
- Tests run **fully in parallel** locally; CI runs three project groups (pages, rooms, web) as parallel jobs with 3 workers each (`E2E_WORKERS`) and 2 retries, and skips them for a PR that only touches docs, Markdown, `.claude/` or `scripts/`, in the `mcr.microsoft.com/playwright` image (keep its tag on the catalog's `@playwright/test` version).
- Time-driven flows (workout-timer phases) use `page.clock.install()` before `goto` and `page.clock.runFor(ms)` to advance — never wait on real wall-clock time.
- Reports land in `playwright-report/` and traces in `test-results/` — both gitignored and in `permissions.deny`. With `CI` set, Playwright also writes `playwright-results.json` (gitignored), which `scripts/e2e-report.ts` turns into the failed and flaky tests of the PR quality report.
