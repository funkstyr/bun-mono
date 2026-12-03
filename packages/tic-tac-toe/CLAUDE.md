# packages/tic-tac-toe

Tic-tac-toe: pure engine + React UI + bot + persistence. Consumed by `apps/web` and `apps/static` via subpath exports.

## Layout

```
src/
├── engine.ts, engine.test.ts        # Pure game engine
├── use-game.ts, use-game.test.ts    # React hook bridging engine ↔ UI
├── storage.ts, storage.test.ts      # Persistence: TanStack DB collections (scores per Difficulty, last side) via @projects/local-store
├── legacy-storage.ts                # Reads the pre-collections keys (tic-tac-toe:stats, tic-tac-toe:side) for the one-time migration
├── game.tsx                         # Solo game vs the bot
├── board-cell.tsx                   # One board cell (shared by solo and Room)
├── cell-keys.ts                     # Stable React keys for the nine cells
├── tic-tac-toe-room.tsx             # Multiplayer board, rendered from a Room snapshot (subpath-exported)
├── room-turn.ts                     # Pure prompt / can-move / can-rematch rules for the Room view
├── use-tictactoe-socket.ts          # Room socket hook (on `@projects/room-client`): board + move/rematch; the app passes its host
├── room.ts                          # tictactoeRoomKind: the tic-tac-toe Room kind's RoomKindModule (server-safe, exported as ./room)
├── room-kind/reducer.ts             # Room reducer: wraps the engine; X = creator, first other mover claims O; rematch swaps sides
├── tic-tac-toe-app.tsx              # App shell (subpath-exported)
├── tic-tac-toe-agent.test.tsx       # ui-sdk agent picks options and plays (jsdom)
├── side-selector.tsx                # core-ui ChoiceControl (ui-sdk SegmentedControl)
├── difficulty-selector.tsx          # core-ui ChoiceControl (ui-sdk SegmentedControl)
└── styles.css                       # Tailwind @source for the package (exported as ./styles.css)
```

## Subpath exports

`./engine`, `./use-game`, `./tic-tac-toe-app`, `./tic-tac-toe-room`, `./room-turn`, `./use-tictactoe-socket`, `./room`, `./styles.css`. `./room` runs on the server (registered by `apps/server` and `apps/rooms-worker`): nothing reachable from it may import React or the DOM.

## Commands

| Command                                          | Purpose        |
| ------------------------------------------------ | -------------- |
| `bun --filter @projects/tic-tac-toe dev`         | tsdown --watch |
| `bun --filter @projects/tic-tac-toe build`       | tsdown         |
| `bun --filter @projects/tic-tac-toe test`        | vitest run     |
| `bun --filter @projects/tic-tac-toe check-types` | tsc --build    |

## Conventions

- **Engine is pure** — same rule as `@projects/royalty`. Tests must run without jsdom.
- **Saves follow ADR 0008** via `@projects/local-store`: `tic-tac-toe:scores` (one row per Difficulty) and `tic-tac-toe:settings` (the `side` row), arktype-checked on load. On first load `createTicTacToeStore` moves the old `tic-tac-toe:stats` / `tic-tac-toe:side` keys in and removes them. `storage.ts` keeps its function API (`readStats`, `writeStats`, `readLastUsedSide`, `persistSide`); never write those keys by hand.
- `react`, `react-dom`, `tailwindcss` are peerDependencies.
- Controls are ui-sdk via `core-ui` (`segmented-control`, `button`). Cell names carry their mark ("Cell 5, X"), so an agent reads the board from the cells; keep that shape (e2e matches it too).
- The package never reads env: each app binds the Room host from its own env (`apps/web/src/components/rooms/room-endpoint.ts`, `apps/static/src/components/rooms/guest-rooms.ts`) and passes it to `useTicTacToeSocket`.
- App shell (`tic-tac-toe-app.tsx`) is what apps mount; route files in `apps/{web,static}` should be thin wrappers around it.
