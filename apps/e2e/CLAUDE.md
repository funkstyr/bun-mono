# apps/e2e

Playwright end-to-end suite, two projects:

- **`chromium`** — `tests/`, against the **`apps/static` preview server** (port 4173, base path `/projects/`).
- **`web`** — `web-tests/`, the signed-in app: `apps/server` (port 3100) + `apps/web` in `vite dev` (port 3101) against a throwaway SQLite file. Set up in `web-stack.ts`.

## Layout

```
tests/
├── idle-rpg/       # away.spec.ts (Offline Progress + Away Summary via page.clock)
├── royalty/        # happy-path.spec.ts, watch.spec.ts
├── tic-tac-toe/    # happy-path.spec.ts
├── workout-timer/  # happy-path.spec.ts
└── a11y.ts         # expectNoSeriousA11yViolations: axe scan helper
web-tests/
├── users.ts        # newUser (unique per call), open (waits for hydration), signUp, signIn
├── auth.spec.ts    # sign up → sign out → sign in
├── account.spec.ts # display name, password, revoke another session
└── chat.spec.ts    # two signed-in users chat in a Room
web-stack.ts        # webServer entries + env for the `web` project
```

Specs find controls by role and name ("Create set", "Active Seconds", `radio` "Easy", the `listbox` "Your hand"): when a control is renamed for the ui-sdk agent bridge, update the spec in the same change.

Each spec calls `expectNoSeriousA11yViolations(page, "<screen>")` at its key screens (after content renders; dialogs while open). It fails on serious/critical axe violations. Fix the UI; if a fix is out of scope, pass `exclude: [{ rule, selector, reason }]` for that one node with a follow-up issue in the reason, never a whole rule.

## Commands

| Command                        | Purpose                       |
| ------------------------------ | ----------------------------- |
| `bun e2e`                      | Run the suite (root shortcut) |
| `bun --filter e2e test:e2e`    | Same, scoped via Turbo        |
| `bun --filter e2e test:e2e:ui` | Open the Playwright UI runner |

## Gotchas

- `playwright.config.ts` starts the static app via `bun --cwd=../static run serve`; CI requires a built `static` bundle, and `web` needs the server's and web app's workspace packages built (`turbo` makes `static#build`, `server#build` and `web#build` `test:e2e` dependencies).
- baseURL is `http://localhost:4173/projects/` (`chromium`) or `http://localhost:3101` (`web`) — relative paths in specs are resolved against it.
- `web` deletes and re-migrates `apps/e2e/tmp/web-e2e.db` (gitignored) on every run via `@projects/db`'s `db:migrate`, with a fresh random `BETTER_AUTH_SECRET`. Every var in `@projects/env/server` is set in `web-stack.ts` (dotenv never overrides a set var), so a developer's `apps/server/.env` can't redirect it. Its servers are never reused: stop anything on 3100/3101 first.
- `web` specs make a new user per test (`newUser`) and use extra `browser.newContext()`s for second devices or second users.
- After a full page load in `web`, go through `open(page, path)`: SSR paints controls before React hydrates them, and an early fill or click is lost.
- Both projects' servers start for any run (Playwright's `webServer` is global); `--project chromium` still boots the `web` stack.
- Tests run **fully in parallel** locally; CI uses 1 worker with 2 retries.
- Time-driven flows (workout-timer phases) use `page.clock.install()` before `goto` and `page.clock.runFor(ms)` to advance — never wait on real wall-clock time.
- Reports land in `playwright-report/` and traces in `test-results/` — both gitignored and in `permissions.deny`.
