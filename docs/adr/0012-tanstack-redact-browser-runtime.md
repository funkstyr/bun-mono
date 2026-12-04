---
status: accepted
---

# TanStack Redact replaces React in the app bundles

`apps/web` and `apps/static` build with `@tanstack/redact`'s Vite plugin (`redact()`, after `@vitejs/plugin-react`). The plugin swaps `react` and `react-dom` for Redact at build time, so source code and packages still import `react`. In `apps/web` (TanStack Start), Redact also does server rendering. That needs `ssr.noExternal: true`, so Vite can rewrite React imports inside server dependencies too. Packages (`packages/*`) are unchanged and still build and test against React.

## Why

- **Smaller downloads, no code changes.** Measured with the default `full` preset (gzip): `apps/static` JS went from 518.7 to 470.0 KB and its entry chunk from 227.0 to 180.5 KB. `apps/web` client JS went from 764.2 to 714.8 KB and its entry chunk from 314.3 to 268.1 KB.
- **Our React usage is plain.** No `useTransition`, `startTransition`, `useDeferredValue`, Suspense boundaries, portals, `<Activity>` or class components. The less common APIs we use (`useSyncExternalStore`, `createRoot`) are ones Redact supports.

## Consequences

- **Unit tests run on React, not Redact.** Vitest doesn't load the app Vite configs, so only `apps/e2e` exercises the runtime users get. Treat an e2e-only failure as a possible Redact difference.
- **Rendering is synchronous.** No time slicing or priority scheduling, so a heavy render can delay input. Concurrent APIs exist but behave differently. Check Redact's compatibility page before adopting one.
- **`StrictMode` doesn't double-invoke** under Redact, so it no longer catches impure renders in the apps' dev servers. Package tests (React) still do.
- **Redact is pre-1.0** (0.3.x) and doesn't claim Safari/Firefox verification. To back out, remove `redact()` from the two Vite configs and restore web's `ssr.noExternal: ["better-auth"]`.
- **Libraries using React internals** (custom renderers like React Three Fiber) won't work. Use the plugin's `skip` option or don't adopt them.
