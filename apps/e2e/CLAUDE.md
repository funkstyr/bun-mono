# apps/e2e

Playwright end-to-end suite. Targets the **`apps/static` preview server** (port 4173, base path `/projects/`).

## Layout

```
tests/
├── idle-rpg/       # away.spec.ts (Offline Progress + Away Summary via page.clock)
├── royalty/        # happy-path.spec.ts, watch.spec.ts
├── tic-tac-toe/    # happy-path.spec.ts
├── workout-timer/  # happy-path.spec.ts
└── a11y.ts         # expectNoSeriousA11yViolations: axe scan helper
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

- `playwright.config.ts` starts the static app via `bun --cwd=../static run serve`; CI requires a built `static` bundle (`turbo` enforces `static#build` as a `test:e2e` dependency).
- baseURL is `http://localhost:4173/projects/` — relative paths in specs are resolved against it.
- Only `chromium` is configured; add a project entry to expand browser coverage.
- Tests run **fully in parallel** locally; CI uses 1 worker with 2 retries.
- Time-driven flows (workout-timer phases) use `page.clock.install()` before `goto` and `page.clock.runFor(ms)` to advance — never wait on real wall-clock time.
- Reports land in `playwright-report/` and traces in `test-results/` — both gitignored and in `permissions.deny`.
