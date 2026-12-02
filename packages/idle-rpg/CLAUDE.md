# packages/idle-rpg

Idle RPG: a local-first idle skilling game. Pure engine + TanStack DB save store + React UI. Consumed by `apps/web` and `apps/static` at `/idle`. Domain language lives in `CONTEXT.md`; storage decisions in `docs/adr/0008-idle-rpg-local-first-save.md`.

## Layout

```
src/
├── content/                 # Skills, Items, Actions (one file per Skill), Tools + Best Tool, catalog lookups
├── progression/xp-curve.ts  # XP Curve (Levels 1–100): levelForXp, xpForLevel, levelProgress
├── progression/pacing.test.ts # Balance guard: hours to Level 2 / 50 / 100 at the best Actions
├── icons/                   # Inline SVG icons: SkillIcon, ItemIcon, ActionIcon (drawn as its output Item); ITEM_ICONS spec table
├── engine/engine.ts         # Pure: startAction, stopAction, settle(save, now), OFFLINE_CAP_MS
├── engine/away-summary.ts   # Pure: awaySummary(before, after), AWAY_SUMMARY_MIN_MS
├── store/save-store.ts      # TanStack DB localStorage collections ↔ Save; meta row (saveId, revision)
├── store/snapshot.ts        # Whole-Save snapshot: toSnapshot, parseSnapshot (arktype), fromSnapshot
├── use-idle-game.ts         # Hook: live queries, schedules the next settle, catches up on load / tab visible
├── use-now.ts               # Ticking clock for progress display only
├── active-action/, actions/, skills/, inventory/, away/   # UI ducks
├── idle-rpg-app.tsx         # App shell (subpath-exported)
└── idle-rpg-agent.test.tsx  # ui-sdk agent mines ore, reads inventory and Level
```

## Subpath exports

`./idle-rpg-app`, `./styles.css`.

## Commands

| Command                                       | Purpose        |
| --------------------------------------------- | -------------- |
| `bun --filter @bun-mono/idle-rpg dev`         | tsdown --watch |
| `bun --filter @bun-mono/idle-rpg build`       | tsdown         |
| `bun --filter @bun-mono/idle-rpg test`        | vitest run     |
| `bun --filter @bun-mono/idle-rpg check-types` | tsc --build    |

## Conventions

- **The Away Summary diffs two Saves** (when the player left vs after catching up), so it stays right even when a throttled background timer settled part of the absence.
- **Engine is pure.** No React, DOM, I/O or `Date.now()`; time is always a parameter. Online and offline progress both go through `settle`; never add a second path.
- **Sync-ready, not synced (ADR 0008).** Every changing `writeSave` bumps `revision`; `saveId` is made on the device. Rows are keyed by domain ids only (Skill id, Item id, `active`), never a server id. Restore a Save only through `parseSnapshot` → `fromSnapshot`, which replaces it whole.
- **The Save is the engine's value type.** The store only maps it to and from collection rows (`readSave`, `writeSave`); no rules live there. XP is stored, Level is always derived.
- **Content is data.** Balancing means editing `content/*`, not the engine. Retuning the XP Curve or Action XP/intervals must keep `pacing.test.ts` green. A new Item needs an `ITEM_ICONS` entry (the `Record<ItemId, …>` type enforces it) whose look differs from every other Item's.
- **Agent-operable UI.** Skills are a ui-sdk Tabs list ("Skills"); a Skill whose Actions carry a `group` (Smithing) nests a second Tabs list ("Smithing recipes": Bars, then one tab per metal); Action buttons read "Start <Action name>"; the Active Action is a Progress named "Active Action: <name>"; Levels and Item counts are Meters ("Mining level", "Copper ore in inventory"). A refused Start stays focusable (`focusableWhenDisabled`) and is described by its reason ("Locked until Level 15", "Not enough Tin ore"); with no Active Action the top bar is a `status` carrying the Stop Reason. The Away Summary is a dialog named "Away Summary", closed by "Continue". Keep these names stable: the agent test and e2e match them.
- Route files render a Skeleton until `useIsClient()`, because the store reads localStorage.
