# packages/core-ui

Styled UI primitives over [ui-sdk](https://ui-sdk.dev) (`@ui-sdk/react`), so every control is agent-operable, plus a few presentational pieces (card, skeleton, confetti). Consumed by every app and most game packages.

## Layout

```
src/
├── button.tsx, input.tsx, textarea.tsx, password-input.tsx, number-input.tsx,
│   field.tsx, select.tsx, dialog.tsx, alert-dialog.tsx, menu.tsx, tabs.tsx,
│   segmented-control.tsx, toggle.tsx, progress.tsx, meter.tsx,
│   listbox.tsx, collapsible.tsx,
│   theme-toggle.tsx, toaster.tsx, toast.ts                  # ui-sdk wrappers
├── choice-control.tsx    # ChoiceControl<T>: a SegmentedControl over typed options
├── card.tsx, skeleton.tsx, confetti.tsx, theme-provider.tsx  # presentational / theming
├── button-variants.ts, input-variants.ts  # shared class strings (also for link-styled buttons)
├── ui-agent.ts           # ui-sdk agent bridge: startUiAgent(), createAgent
├── use-is-client.ts, utils.ts
├── use-delayed-action.ts # Run an action once after a delay; re-arms when the action changes (bot pacing)
├── view-transition.ts    # withViewTransition, viewTransitionName, routeViewTransition (View Transitions helper)
└── styles.css            # Tailwind layer + CSS vars (exported as ./styles.css)
```

Each primitive is its own subpath export (`@projects/core-ui/button`, `/card`, …) so consumers tree-shake naturally.

## Commands

| Command                                      | Purpose        |
| -------------------------------------------- | -------------- |
| `bun --filter @projects/core-ui dev`         | tsdown --watch |
| `bun --filter @projects/core-ui build`       | tsdown         |
| `bun --filter @projects/core-ui check-types` | tsc --build    |
| `bun --filter @projects/core-ui test`        | vitest run     |

## Conventions

- **One primitive per file, one subpath export per primitive.** When adding a new primitive: create `src/<name>.tsx` and add the `./` export to `package.json` (`bun turbo gen export`). tsdown picks up every `src/*.ts(x)` automatically.
- Imports from this package must use the subpath form (`@projects/core-ui/button`), not a root import — there is no `.` export.
- Tailwind classes use the CSS vars in `styles.css`; theming flows through `theme-provider`.
- `react`, `react-dom`, `tailwindcss`, `tw-animate-css`, and `lucide-react` are **peerDependencies** (versions from the root catalog) — don't add them to `dependencies`.
- New primitives wrap the matching ui-sdk component (follow the `ui-sdk` skill); there is no shadcn CLI. For a link that looks like a button, put `buttonVariants(...)` on the router `Link` rather than rendering a `Button` as a link.

## Motion

- **Tokens** (`:root` in `styles.css`): durations `--motion-fast` (120ms), `--motion-base` (200ms), `--motion-slow` (320ms); easings `--ease-enter` (things arriving) and `--ease-card` (a damped spring, for cards moving). In Tailwind: `duration-(--motion-fast) ease-(--ease-enter)`. Take every new duration and easing from them, and animate only `transform` and `opacity`.
- **Reduced motion is handled once**: under `prefers-reduced-motion: reduce` the duration tokens are `0ms` and the `::view-transition-*` pseudo-elements don't animate. Components never check the preference themselves. (An older blanket clamp in `@layer base` also shortens any animation not on the tokens yet.)
- **`withViewTransition(update, types?)`** runs a state update inside `document.startViewTransition` (tagged with `types`, for `:active-view-transition-type()` rules) and resolves once it has run. Without the API, or under reduced motion, it runs the update directly. Plain DOM, so it works under Redact (ADR-0012): no animation libraries.
- **`viewTransitionName(kind, id)`** names one card or Seat (`card-…`, `seat-…`), escaping characters a CSS identifier can't hold. A name must be unique in the document while a transition runs, or the browser skips the transition.
- **Route changes**: both hosts pass `routeViewTransition` as TanStack Router's `defaultViewTransition`. A path change (not the first load, not reduced motion) runs as a view transition of type `route`; `styles.css` then names the page (`[data-page-transition]`, on game-shell's `AppShell` `<main>`) `page`, fades the old one out over `--motion-fast` and rises the new one in over `--motion-base`, while the header stays put. Browsers without transition types crossfade the whole document; browsers without View Transitions just navigate.

## ui-sdk

- `@ui-sdk/core` and `@ui-sdk/react` are pinned to an **exact beta** here, not in the catalog — no other workspace depends on them. Bump deliberately and re-copy `.claude/skills/ui-sdk` from `node_modules/@ui-sdk/core/skills/ui-sdk`.
- Follow the `ui-sdk` skill. Installed docs: `node_modules/@ui-sdk/react/docs/llms.txt`.
- Nest a dialog by putting its `Dialog` inside the parent's content, outside any `<form>` (ui-sdk warns on nested forms).
- `Input` and `Textarea` take `onValueChange(value)`, not `onChange(event)`. Give each a name: a `Field` + `FieldLabel` (`className="sr-only"` when there's no visible label) or `aria-label`.
- `toast` / `Toaster` are ui-sdk too, so agents can read results and press toast actions.
- Toast options follow ui-sdk: `action: { label, onAction }`, one `onDismiss({ reason })` (no `onAutoClose`). The stack layout lives in `styles.css`.
- Wrappers style ui-sdk parts from `data-*` state (`data-open`, `data-highlighted`, `data-starting-style`, …). Popups render in the top layer: no Portal or Positioner.
- `listbox` re-exports ui-sdk's `Listbox` unwrapped (it's generic over its value; `ComponentProps` would erase its props) and styles only `ListboxItem`. `collapsible` likewise re-exports `Collapsible` / `CollapsiblePanel` and wraps the trigger with a chevron. `Meter` with no children draws a `MeterTrack` + `MeterIndicator` filled to its value; give it children to name and value any other drawing of a quantity (a card count). `MeterIndicator fraction={…}` fills to something finer than the value (a Level meter whose bar is XP into the Level).
- `ChoiceControl<T>` is a `SegmentedControl` over typed `options`: `onChange` gets a `T` back, so call sites need no type guard; leaving out `onChange` makes it read-only.
- `useDelayedAction(delayMs | null, action)` runs `action` once after the delay and re-arms whenever `action` changes. Games pace bot moves with it: memoize the move on the state it was decided for, so it never lands on another.
- `DialogContent` takes `showClose={false}` for a dialog with one way out (pair with `dismissible={false}` on `Dialog`).
- Wrapper props take `className` as a string only; parts that add icons (`SelectTrigger`, `SelectItem`) take plain `ReactNode` children, not render functions.
- The agent bridge (`snapshot()` / `act()`) sees **only ui-sdk components**: a raw `<button>` or `<input>` is invisible to it.
- **Touch targets**: under `@media (pointer: coarse)`, `styles.css` gives buttons, inputs, options, menu items and nav links a 44px minimum each way (zero specificity, so a utility can override it). Size classes like `sm` / `icon-sm` stay compact for mouse users. `NumberInput` narrows its value box and `DialogContent` moves its close button on coarse pointers to make room.
- `styles.css` starts with `@layer ui-sdk;` so app styles win over ui-sdk's behavior CSS, and `@source`s `.ts` as well as `.tsx`: class strings live in `button-variants.ts` / `input-variants.ts`.
