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
├── cell-keys.ts                     # Stable React keys for the nine cells
├── tic-tac-toe-room.tsx             # Multiplayer board, rendered from a Room snapshot (subpath-exported)
├── room-turn.ts                     # Pure prompt / can-move / can-rematch rules for the Room view
├── room-endpoint.ts                 # Room socket target (Bun server or rooms-worker guest), guest secret, guest slugs
├── use-tictactoe-socket.ts          # PartySocket hook playing a Room; the app passes its host via `socketOptionsFor`
├── tic-tac-toe-app.tsx              # App shell (subpath-exported)
├── tic-tac-toe-agent.test.tsx       # ui-sdk agent picks options and plays (jsdom)
├── side-selector.tsx                # ui-sdk SegmentedControl
├── difficulty-selector.tsx          # ui-sdk SegmentedControl
└── styles.css                       # Tailwind @source for the package (exported as ./styles.css)
```

## Subpath exports

`./engine`, `./use-game`, `./tic-tac-toe-app`, `./tic-tac-toe-room`, `./room-turn`, `./room-endpoint`, `./use-tictactoe-socket`, `./styles.css`.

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
- The package never reads env: each app binds the Room host from its own env (`apps/web/src/components/rooms/room-endpoint.ts`, `apps/static/src/components/rooms/guest-rooms.ts`) and passes it to `useTicTacToeSocket`.
- App shell (`tic-tac-toe-app.tsx`) is what apps mount; route files in `apps/{web,static}` should be thin wrappers around it.
