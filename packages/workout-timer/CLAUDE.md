# packages/workout-timer

Interval timer: pure engine + React UI + audio cues + persistence + wake-lock. Consumed by `apps/web` and `apps/static` via subpath exports.

## Layout

```
src/
├── engine.ts, engine.test.ts         # Pure timer engine
├── cascade.ts, cascade.test.ts       # Round/set cascade logic
├── schemas.ts                        # arktype schemas (timer config)
├── format.ts                         # Duration formatting
├── storage.ts, storage.test.ts       # Persistence
├── audio.ts                          # Audio cues
├── use-timer-engine.ts               # Main React hook
├── use-timers.ts, use-wake-lock.ts   # Supporting hooks
├── countdown-ring.tsx                # SVG countdown ring
├── timer-app.tsx                     # App shell (subpath-exported)
├── timer-app-agent.test.tsx          # ui-sdk agent drives the whole app (jsdom)
├── form/                             # @tanstack/react-form helpers
│   ├── field-error.tsx, form-utils.ts, name-text-field.tsx, number-field.tsx
├── list/                             # Library tabs, saved cards, sets/workouts lists
├── workout/                          # Workout editor, slot rows, nested set picker
├── set-editor/                       # Set/round editor dialog
│   ├── editor-sheet.tsx, duration-fields.tsx, validators.ts
├── styles.css                        # Tailwind @source + CSS vars (exported as ./styles.css)
└── runner/                           # Running a set or workout
    ├── runner-host.tsx, runner-view.tsx   # Host loads the saved set/workout; view runs it (mute, sequence)
    ├── active-view.tsx, complete-view.tsx # In-progress and finished screens
    └── phase-helpers.ts
```

## Subpath exports

`./engine`, `./cascade`, `./schemas`, `./format`, `./storage`, `./audio`, `./countdown-ring`, `./timer-app`, `./use-timer-engine`, `./use-timers`, `./use-wake-lock`, `./styles.css`.

## Commands

| Command                                            | Purpose        |
| -------------------------------------------------- | -------------- |
| `bun --filter @projects/workout-timer dev`         | tsdown --watch |
| `bun --filter @projects/workout-timer build`       | tsdown         |
| `bun --filter @projects/workout-timer test`        | vitest run     |
| `bun --filter @projects/workout-timer check-types` | tsc --build    |

## Conventions

- **Engine is pure** — same rule as the other game packages. Tests run without jsdom.
- **Schemas use arktype** (`schemas.ts`) — single source of truth for timer config validation.
- Drag-and-drop reordering uses `@dnd-kit/*`. Each slot's actions menu (Move up / Move down / Remove) does the same without dragging, for keyboard users and agents.
- **Controls are ui-sdk** (`core-ui` wrappers: `button`, `dialog`, `tabs`, `menu`, `number-input`, `toggle`, `progress`), so the agent bridge can operate every screen. Keep names unique: duration fields are "Active Minutes" etc. via an `sr-only` prefix. The countdown ring and total line are `Progress` parts: their `aria-label` carries the phase and round, their value the time. The drag handle is the one plain `<button>`.
- Forms use `@tanstack/react-form` + helpers in `src/form/`.
- `react`, `react-dom`, `tailwindcss`, `lucide-react` are peerDependencies.
- Audio + wake-lock are browser-only — guard with feature detection, never assume availability.
