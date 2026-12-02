# packages/tic-tac-toe

Tic-tac-toe: pure engine + React UI + bot + persistence. Consumed by `apps/web` and `apps/static` via subpath exports.

## Layout

```
src/
├── engine.ts, engine.test.ts        # Pure game engine
├── use-game.ts, use-game.test.ts    # React hook bridging engine ↔ UI
├── storage.ts                       # Persistence
├── game.tsx                         # Solo game vs the bot
├── board-cell.tsx                   # One board cell (shared by solo and Room)
├── tic-tac-toe-room.tsx             # Multiplayer board, rendered from a Room snapshot (subpath-exported)
├── room-turn.ts                     # Pure prompt / can-move / can-rematch rules for the Room view
├── tic-tac-toe-app.tsx              # App shell (subpath-exported)
├── tic-tac-toe-agent.test.tsx       # ui-sdk agent picks options and plays (jsdom)
├── side-selector.tsx                # ui-sdk SegmentedControl
└── difficulty-selector.tsx          # ui-sdk SegmentedControl
```

## Subpath exports

`./engine`, `./use-game`, `./tic-tac-toe-app`, `./tic-tac-toe-room`, `./styles.css`.

## Commands

| Command                                          | Purpose        |
| ------------------------------------------------ | -------------- |
| `bun --filter @projects/tic-tac-toe dev`         | tsdown --watch |
| `bun --filter @projects/tic-tac-toe build`       | tsdown         |
| `bun --filter @projects/tic-tac-toe test`        | vitest run     |
| `bun --filter @projects/tic-tac-toe check-types` | tsc --build    |

## Conventions

- **Engine is pure** — same rule as `@projects/royalty`. Tests must run without jsdom.
- `react`, `react-dom`, `tailwindcss` are peerDependencies.
- Controls are ui-sdk via `core-ui` (`segmented-control`, `button`). Cell names carry their mark ("Cell 5, X"), so an agent reads the board from the cells; keep that shape (e2e matches it too).
- App shell (`tic-tac-toe-app.tsx`) is what apps mount; route files in `apps/{web,static}` should be thin wrappers around it.
