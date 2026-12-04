# packages/config

Shared build/test/typecheck config. **No runtime code.** Every other workspace devDepends on it.

## Exports

| Export                                     | Purpose                                                                                                   |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `@projects/config/tsconfig.base.json`      | Base tsconfig — strict flags; every preset below extends it                                               |
| `@projects/config/tsconfig.lib.json`       | Library package preset: composite `.d.ts` emit to `dist/`, tests and `_*` utils excluded                  |
| `@projects/config/tsconfig.react-lib.json` | The lib preset plus JSX, DOM `lib`, React `types`, `.tsx` sources                                         |
| `@projects/config/tsconfig.vite-app.json`  | Vite SPA preset (`apps/web`, `apps/static`): `noEmit`, DOM, `vite/client`, `@/*` alias                    |
| `@projects/config/tsdown`                  | Shared tsdown bundler config                                                                              |
| `@projects/config/vitest`                  | Vitest presets: `nodePreset`, `browserPreset`, `uiPreset` (+ ui-sdk stubs), `uiAppPreset` (+ `@/*` alias) |
| `@projects/config/vitest-setup-browser`    | Browser-mode vitest setup (jsdom + RTL)                                                                   |
| `@projects/config/vitest-setup-ui-sdk`     | Opt-in jsdom stubs (popover, layout, matchMedia with reduced motion) for ui-sdk agent tests               |

## Gotchas

- A change here ripples through **every** workspace — bump deliberately and run `bun check` before committing.
- No `dist/` — this package ships sources directly (tsconfig is JSON, configs are `.js`/`.ts`).
- The tsconfig presets write paths as `${configDir}/…` so they resolve against the extending workspace. A plain `./src` there would point at `packages/config/src`.
- `tsc --build` doesn't notice a preset change that only flips an option; after editing a preset, delete the packages' `dist/` (or `tsc --build --force`) before trusting a green `check-types`.
- Under GitHub Actions the vitest presets set `reporters` so each workspace's job summary is titled `Vitest: <package name>` (read from the cwd's `package.json`). Elsewhere they leave `reporters` out entirely: even `reporters: undefined` replaces Vitest's defaults and silences the run.
- Don't add runtime helpers here. If you need shared runtime code, create a new package.
