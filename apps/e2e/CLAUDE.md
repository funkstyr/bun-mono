# apps/e2e

Playwright end-to-end suite. Targets the **`apps/static` preview server** (port 4173, base path `/projects/`); the `rooms` project plays guest Rooms against a local rooms-worker.

## Layout

```
tests/
├── idle-rpg/       # away.spec.ts (Offline Progress + Away Summary via page.clock)
├── royalty/        # happy-path.spec.ts, watch.spec.ts
├── rooms/          # Multiplayer against a local rooms-worker: tic-tac-toe.spec.ts, royalty.spec.ts; guests.ts helpers
├── tic-tac-toe/    # happy-path.spec.ts
└── workout-timer/  # happy-path.spec.ts
```

Specs find controls by role and name ("Create set", "Active Seconds", `radio` "Easy", the `listbox` "Your hand"): when a control is renamed for the ui-sdk agent bridge, update the spec in the same change.

## Commands

| Command                        | Purpose                       |
| ------------------------------ | ----------------------------- |
| `bun e2e`                      | Run the suite (root shortcut) |
| `bun --filter e2e test:e2e`    | Same, scoped via Turbo        |
| `bun --filter e2e test:e2e:ui` | Open the Playwright UI runner |

## Gotchas

- `playwright.config.ts` starts the static app via `bun --cwd=../static run serve`; CI requires a built `static` bundle (`turbo` enforces `static#build` as a `test:e2e` dependency).
- baseURL is `http://localhost:4173/projects/` — relative paths in specs are resolved against it.
- Two projects, both Chromium. `chromium` runs everything except `tests/rooms` against the static preview on :4173. `rooms` runs `tests/rooms` against a second static build (`apps/static/dist-rooms`, gitignored) on :4174, built with `VITE_ROOM_HOST=http://localhost:8788`, and `wrangler dev` on :8788 with `ALLOWED_ORIGINS` set to that site. Both servers are local: nothing reaches the deployed worker or its Lobby. Run one project with `bunx playwright test --project=rooms`.
- The second static preview passes `--bypass-lock`: Vite 8 allows one `vite preview` per project otherwise.
- Each `rooms` spec uses a fresh slug (`newRoomSlug()`) and one browser context per guest (each its own guest secret). `playUntilGameEnds` plays seated guests' turns (pass when allowed, else lead the first card) until "Next Game starting…".
- Tests run **fully in parallel** locally; CI uses 1 worker with 2 retries.
- Time-driven flows (workout-timer phases) use `page.clock.install()` before `goto` and `page.clock.runFor(ms)` to advance — never wait on real wall-clock time.
- Reports land in `playwright-report/` and traces in `test-results/` — both gitignored and in `permissions.deny`.
