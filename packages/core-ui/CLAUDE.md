# packages/core-ui

Styled UI primitives over [ui-sdk](https://ui-sdk.dev) (`@ui-sdk/react`), so every control is agent-operable, plus a few presentational pieces (card, skeleton, confetti). Consumed by every app and most game packages.

## Layout

```
src/
├── button.tsx, input.tsx, textarea.tsx, password-input.tsx, number-input.tsx,
│   field.tsx, select.tsx, dialog.tsx, alert-dialog.tsx, menu.tsx, tabs.tsx,
│   segmented-control.tsx, toggle.tsx, progress.tsx, meter.tsx,
│   listbox.tsx, collapsible.tsx, sheet.tsx, switch.tsx, badge.tsx,
│   theme-toggle.tsx, toaster.tsx, toast.ts                  # ui-sdk wrappers
├── choice-control.tsx    # ChoiceControl<T>: a SegmentedControl over typed options
├── game-header.tsx       # GameHeader, GameAction, GameToggle, SiteNavProvider: a game page's header and its Game actions (⋯)
├── card.tsx, skeleton.tsx, confetti.tsx, theme-provider.tsx  # presentational / theming
├── button-variants.ts, input-variants.ts  # shared class strings (also for link-styled buttons)
├── ui-agent.ts           # ui-sdk agent bridge: startUiAgent(), createAgent
├── use-is-client.ts, use-media-query.ts, utils.ts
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
- New primitives wrap the matching ui-sdk component (follow the `ui-sdk` skill), and arrive through the shadcn CLI when its registry has one ([below](#adding-a-component-shadcn-cli)). For a link that looks like a button, put `buttonVariants(...)` on the router `Link` rather than rendering a `Button` as a link.

## Adding a component (shadcn CLI)

`components.json` here uses shadcn's **ui-sdk base** in the **`ui-sdk-nova`** style (nova is what core-ui started from as `base-nova`, and its sizes and radii sit closest to `styles.css`). Its aliases all point at `src/` (through a bare `@projects/core-ui` → `./src` entry in `tsconfig.json` `paths`, which exists only for the CLI), so a component lands flat as `src/<name>.tsx`.

```sh
cd apps/web   # or apps/static, or packages/core-ui itself
bunx --bun shadcn@latest add <name> --dry-run --view   # read it first
bunx --bun shadcn@latest add <name>
```

From an app it runs in monorepo mode: the app's `components.json` has `ui` = `@projects/core-ui` (a bare `paths` entry in the app's `tsconfig.json`, again only for the CLI), so the file still lands in `packages/core-ui/src/`. A block's own files would land in the app's `@/components`.

- **Never run `add` over an existing wrapper** (button, dialog, select, toast, sheet, …), and never pass `--overwrite`: they've diverged on purpose (motion tokens, the toast stack, `GameHeader`, `ChoiceControl`, agent tests). When the file exists the CLI asks before overwriting; answer no. `--dry-run --diff` is fine for seeing what upstream changed.
- **Then adapt the file** before committing:
  - `import { cn } from "cn"` → `import { cn } from "./utils"`, and remove the `cn` dependency the CLI adds to `package.json` (`bun install` after). We keep `clsx` + `tailwind-merge`.
  - Props: `WithClassName<ComponentProps<typeof X>>` (string `className` only), and oxfmt's style (`bun fix`).
  - Motion: take durations and easings from the tokens and animate only `transform` / `opacity` (registry output uses `transition-all`).
  - Touch: a `<button>`-based control gets the coarse-pointer 44px minimum; check its shape on a phone.
  - The registry's `cn-*` style classes arrive already inlined as plain Tailwind on our tokens; nothing to add to `styles.css`. Keep `@layer ui-sdk;` its first line.
  - Add the `./<name>` export (`bun turbo gen export`), a test (unit and an agent `snapshot()` / `act()` case), and the file to the layout above.
- The registry tracks the ui-sdk version: if it moves past the beta pinned here, bump both together.

## Motion

- **Tokens** (`:root` in `styles.css`): durations `--motion-fast` (120ms), `--motion-base` (200ms), `--motion-slow` (320ms); easings `--ease-enter` (things arriving) and `--ease-card` (a damped spring, for cards moving). In Tailwind: `duration-(--motion-fast) ease-(--ease-enter)`. Take every new duration and easing from them, and animate only `transform` and `opacity`.
- **Reduced motion is handled once**: under `prefers-reduced-motion: reduce` the duration tokens are `0ms` and the `::view-transition-*` pseudo-elements don't animate. Components never check the preference themselves. (An older blanket clamp in `@layer base` also shortens any animation not on the tokens yet.)
- **`withViewTransition(update, types?)`** runs a state update inside `document.startViewTransition` (tagged with `types`, for `:active-view-transition-type()` rules) and resolves once it has run, to the running `ViewTransition` (for its `ready` / `finished`) or `null` when it ran the update directly. Without the API, or under reduced motion, it runs the update directly; `canViewTransition()` says which ahead of time, for a caller that stages an update only when it will animate. Plain DOM, so it works under Redact (ADR-0012): no animation libraries.
- **`viewTransitionName(kind, id)`** names one card or Seat (`card-…`, `seat-…`), escaping characters a CSS identifier can't hold. A name must be unique in the document while a transition runs, or the browser skips the transition.
- **Route changes**: both hosts pass `routeViewTransition` as TanStack Router's `defaultViewTransition`. A path change (not the first load, not reduced motion) runs as a view transition of type `route`; `styles.css` then names the page (`[data-page-transition]`, on game-shell's `AppShell` `<main>`) `page`, fades the old one out over `--motion-fast` and rises the new one in over `--motion-base`, while the header stays put. Browsers without transition types crossfade the whole document; browsers without View Transitions just navigate.

## ui-sdk

- `@ui-sdk/core` and `@ui-sdk/react` are pinned to an **exact beta** here, not in the catalog — no other workspace depends on them. Bump deliberately and re-copy `.claude/skills/ui-sdk` from `node_modules/@ui-sdk/core/skills/ui-sdk`.
- Follow the `ui-sdk` skill. Installed docs: `node_modules/@ui-sdk/react/docs/llms.txt`.
- Nest a dialog by putting its `Dialog` inside the parent's content, outside any `<form>` (ui-sdk warns on nested forms).
- `Input` and `Textarea` take `onValueChange(value)`, not `onChange(event)`. Give each a name: a `Field` + `FieldLabel` (`className="sr-only"` when there's no visible label) or `aria-label`.
- `toast` / `Toaster` are ui-sdk too, so agents can read results and press toast actions. Below 640px the `Toaster` stacks toasts at the top (`side="top"`, under a game header's bar), so they never cover a game's hand at the bottom; wider, bottom right.
- Toast options follow ui-sdk: `action: { label, onAction }`, one `onDismiss({ reason })` (no `onAutoClose`). The stack layout lives in `styles.css`.
- Wrappers style ui-sdk parts from `data-*` state (`data-open`, `data-highlighted`, `data-starting-style`, …). Popups render in the top layer: no Portal or Positioner.
- `listbox` re-exports ui-sdk's `Listbox` unwrapped (it's generic over its value; `ComponentProps` would erase its props) and styles only `ListboxItem`. `collapsible` likewise re-exports `Collapsible` / `CollapsiblePanel` and wraps the trigger with a chevron. `Meter` with no children draws a `MeterTrack` + `MeterIndicator` filled to its value; give it children to name and value any other drawing of a quantity (a card count). `MeterIndicator fraction={…}` fills to something finer than the value (a Level meter whose bar is XP into the Level).
- **`Switch`** (`./switch`, from `shadcn add switch`) turns a setting on or off at once (Hide full tables). Wrap it and its fixed text in a `<label>`, which names it. `size` is `"default"` or `"sm"`. Its track stays compact on touch screens: `styles.css` makes the wrapping label the 44px target instead. Agents see it as a `switch` and `toggle` it.
- **`Badge`** (`./badge`, from `shadcn add badge`) is a small count or status beside other text (an unread count in a tab or button). Not a control and not ui-sdk, so agents read it only as part of the name around it: give a number its meaning with `sr-only` text ("2 unread").
- `ChoiceControl<T>` is a `SegmentedControl` over typed `options`: `onChange` gets a `T` back, so call sites need no type guard; leaving out `onChange` makes it read-only.
- `useDelayedAction(delayMs | null, action)` runs `action` once after the delay and re-arms whenever `action` changes. Games pace bot moves with it: memoize the move on the state it was decided for, so it never lands on another.
- **`Sheet`** (`./sheet`) is a bottom sheet over ui-sdk's `Drawer` (the dialog that slides from an edge: Dialog's focus and dismissal, plus swipe and snap points), with `SheetTrigger`, `SheetContent` (grip, Close button), `SheetHeader`, `SheetTitle`, `SheetDescription`, `SheetBody` (the part that scrolls; a drag scrolls it to its top before it moves the sheet) and `SheetClose`. Props:
  - `heights` — resting heights, smallest first, from `"content"` (its own height, the default), `"half"`, `"full"`. More than one adds a `Resize` handle (press, arrows, Home/End) and opens at the first.
  - `modal` — `true` (default): dimmed, inert page, focus trapped, an outside press closes it (Rules, results, session summary, a menu). `false`: no dim, no inert page, no focus trap, and an outside press leaves it open, so the page behind stays usable (the Log/Chat sheet over the Table); it closes from its Close button, Escape or a swipe down.
  - `closeOnOutsidePress` — defaults to `modal`. A non-modal sheet can turn it on and keep a press on part of the page from closing it with `details.cancel()` in `onOpenChange` (reason `outside-press`), as Royalty's Log/Chat sheet does for its dock.
  - It always uses ui-sdk's `pointer` driver: the `auto` choice (native scroll snap on touch) slides even under reduced motion and leaves scroll-linked animations that never finish. ui-sdk moves the sheet with its own spring (not the motion tokens) and fades it instead under reduced motion. A scrolling `SheetBody` needs a name and `tabIndex={0}` (axe `scrollable-region-focusable`).
  - Agents see it as a `drawer`. To switch Sheet ↔ Dialog by width, branch on `useMediaQuery` (`./use-media-query`: `false` on the server and while hydrating) as Royalty's `RulesModal` does; the switch remounts, so an open one closes on resize.
- **`GameHeader`** (`./game-header`) is a game page's header: `title` (the page's `h1`), `status` beside it (Game N, Live), `actions` (`GameAction`s; none, no ⋯) and `className` for the game's content width. Its actions sit behind a "Game actions" (⋯) button: below 640px a modal core-ui `Sheet` of full-width buttons, wider a `Menu` of menu items, the same names either way (`data-game-action` on each). In the sheet an action runs once the sheet has closed, so focus is back on ⋯ when it opens a dialog. An action that opens a dialog renders that dialog outside the header and opens it from `onSelect` (the menu and sheet unmount their content). Not ui-sdk's `presentation="auto"`: that sheet's touch driver leaves animations that never finish, which hangs e2e's `settleAnimations`.
  - **`GameToggle`** is a setting among the actions that takes effect at once (Royalty's Vibrate): `checked`, `onCheckedChange`, its fixed name as children. In the sheet a `Switch` in its `<label>`, in the menu a `MenuCheckboxItem` (a `menuitemcheckbox`, since a switch isn't a valid child of a `menu`); neither closes them. Marked `data-game-setting`, not `data-game-action`, so lists of actions stay actions.
  - Below 640px it's the page's only bar: sticky at the top, carrying the `SiteNavProvider`'s `leading` (game-shell's sections menu) and `trailing` (theme toggle); game-shell hides the site header while a `[data-game-header]` is on the page.
- `DialogContent` takes `showClose={false}` for a dialog with one way out (pair with `dismissible={false}` on `Dialog`).
- Wrapper props take `className` as a string only; parts that add icons (`SelectTrigger`, `SelectItem`) take plain `ReactNode` children, not render functions.
- The agent bridge (`snapshot()` / `act()`) sees **only ui-sdk components**: a raw `<button>` or `<input>` is invisible to it.
- **Touch targets**: under `@media (pointer: coarse)`, `styles.css` gives buttons, inputs, options, menu items and nav links a 44px minimum each way (zero specificity, so a utility can override it). Size classes like `sm` / `icon-sm` stay compact for mouse users. `NumberInput` narrows its value box and `DialogContent` moves its close button on coarse pointers to make room.
- `styles.css` starts with `@layer ui-sdk;` so app styles win over ui-sdk's behavior CSS, and `@source`s `.ts` as well as `.tsx`: class strings live in `button-variants.ts` / `input-variants.ts`.
