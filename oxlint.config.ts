import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

// Package boundaries (no-restricted-imports). An override replaces the rule's
// options for the files it matches, so each later, narrower override repeats
// the restrictions of the broader ones it sits inside.
type Restriction = { group?: Array<string>; regex?: string; message: string };

const noApps: Restriction = {
  // The apps' workspace names, or a relative path into apps/.
  regex: "^(web|server|static|e2e|rooms-worker)(/|$)|(^|/)apps/",
  message: "Packages are shared by the apps: a package must not import from apps/.",
};

const noGameShell: Restriction = {
  group: ["@projects/game-shell", "@projects/game-shell/*"],
  message: "game-shell hosts the games: a game package must not import it back.",
};

// React, the DOM's UI kits and hooks. Import specifiers carry no extension,
// so a relative `.tsx` component is caught only through what it imports.
const uiModules = [
  "react",
  "react/*",
  "react-dom",
  "react-dom/*",
  "@projects/core-ui",
  "@projects/core-ui/*",
  "@projects/room-client",
  "@projects/room-client/*",
  "@ui-sdk/*",
  "@tanstack/react-*",
  "lucide-react",
  "**/use-*",
  "**/*.tsx",
];

const noUiInWorker: Restriction = {
  group: uiModules,
  message: "Bundled into the rooms-worker (workerd): no React, DOM or UI modules.",
};

const noUiInEngine: Restriction = {
  group: uiModules,
  message: "The engine is pure (see the package CLAUDE.md): no React, DOM or UI modules.",
};

const restrict = (...patterns: Array<Restriction>) => ["error", { patterns }] as const;

// Base: @cloudflare/oxlint-config (nkzw + type-aware safety rules, including
// the `quality/*` rules it adopted from anti-slop).
//
// The vendored anti-slop plugin (tools/oxlint/anti-slop) stays registered
// only for rules the preset does not cover. Overlapping anti-slop rules are
// left off so nothing reports twice. See tools/oxlint/anti-slop/UPSTREAM.md.
export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: [
    ...cloudflare.ignorePatterns,
    "**/routeTree.gen.ts",
    // `wrangler types` output (apps/rooms-worker).
    "**/worker-configuration.d.ts",
    "**/drizzle/migrations/**",
    "**/.turbo/**",
    "**/dist/**",
    "**/prototype-*/**",
    ".agent/**",
    ".agents/**",
    ".claude/**",
    ".codex/**",
    ".cursor/**",
    "tools/oxlint/anti-slop/**",
  ],
  plugins: [
    "typescript",
    "unicorn",
    "oxc",
    "react",
    "react-perf",
    "jsx-a11y",
    "import",
    "promise",
    "vitest",
  ],
  jsPlugins: [
    { name: "anti-slop", specifier: "./tools/oxlint/anti-slop/index.ts" },
    { name: "anti-slop-effect", specifier: "./tools/oxlint/anti-slop/effect/index.ts" },
  ],
  // Project policy predating the preset: keep oxlint's category defaults on.
  categories: {
    correctness: "error",
    suspicious: "error",
    perf: "error",
  },
  rules: {
    "unicorn/no-null": "off",
    "unicorn/filename-case": "off",
    "react/react-in-jsx-scope": "off",

    // Bug classes and dead code, caught on every lint run:
    // import loops, which break module init order and tree-shaking.
    "import/no-cycle": "error",
    // calls to APIs their library marks @deprecated.
    "typescript/no-deprecated": "error",
    // conditions the types prove always true or false: dead branches.
    "typescript/no-unnecessary-condition": "error",
    // `||` that also swallows 0 and false. Strings are exempt: `||` on a
    // string falls back on "" too, which every such use here relies on.
    "typescript/prefer-nullish-coalescing": ["error", { ignorePrimitives: { string: true } }],
    // `a && a.b` chains that `a?.b` says in one step.
    "typescript/prefer-optional-chain": "error",
    // functions with too many paths to follow: a split candidate, not a gate.
    complexity: ["warn", { max: 20 }],

    // House style's file-size rule (.claude/skills/house-style/SKILL.md).
    // A warning, not an error: it flags a split candidate, and `bun lint`
    // doesn't pass --deny-warnings. Cohesive modules are exempt below.
    "max-lines": ["warn", { max: 400, skipBlankLines: true, skipComments: true }],

    // A <label> wrapping core-ui's Switch names it (the ui-sdk switch pattern).
    "jsx-a11y/label-has-associated-control": ["error", { controlComponents: ["Switch"] }],

    // Preset rules adjusted for this repo:
    // - arktype's documented narrowing is `result instanceof type.errors`, and
    //   anti-slop/no-runtime-typeof steers runtime checks toward `instanceof`.
    "@nkzw/no-instanceof": "off",
    // Packages have no logger dependency; warn/error are the reporting
    // channel there. Plain `console.log` stays banned outside scripts.
    "no-console": ["error", { allow: ["warn", "error"] }],
    // Global stylesheets are side-effect imports by design, and so is the
    // rooms-worker's arktype config, which must run before arktype loads.
    "import/no-unassigned-import": ["error", { allow: ["**/*.css", "./arktype-config"] }],

    // anti-slop rules with no equivalent in the preset.
    "anti-slop/no-module-mocking": "error",
    "anti-slop/no-runtime-typeof": "error",
    "anti-slop/no-shape-in-symbol-names": "error",
    "anti-slop/no-unknown-parameters": "error",
    "anti-slop/require-readable-spacing": "error",
    "anti-slop/require-safety-comment-for-type-assertion": "error",
    "anti-slop-effect/no-manual-effect-error-tag": "error",
    "anti-slop-effect/no-manual-tag-comparison": "error",
    "anti-slop-effect/no-manual-tagged-construction": "error",
    "anti-slop-effect/no-service-constructor-imports": "error",
    "anti-slop-effect/prefer-effect-match": "error",
  },
  overrides: [
    // Package boundaries, broadest first (see `restrict` above).
    {
      files: ["packages/**"],
      rules: { "no-restricted-imports": restrict(noApps) },
    },
    {
      files: [
        "packages/royalty/**",
        "packages/tic-tac-toe/**",
        "packages/idle-rpg/**",
        "packages/workout-timer/**",
      ],
      rules: { "no-restricted-imports": restrict(noApps, noGameShell) },
    },
    {
      // The Room kinds: registered by apps/server and bundled into the
      // rooms-worker, with everything they import (packages/royalty/CLAUDE.md).
      files: [
        "packages/royalty/src/room-kind/**",
        "packages/royalty/src/room.ts",
        "packages/royalty/src/room-signals.ts",
        "packages/royalty/src/game-archive.ts",
        "packages/royalty/src/engine.ts",
        "packages/royalty/src/bot.ts",
        "packages/royalty/src/seat-occupancy.ts",
        "packages/tic-tac-toe/src/room-kind/**",
        "packages/tic-tac-toe/src/room.ts",
        "packages/tic-tac-toe/src/engine.ts",
      ],
      rules: { "no-restricted-imports": restrict(noApps, noGameShell, noUiInWorker) },
    },
    {
      files: ["packages/idle-rpg/src/engine/**", "packages/workout-timer/src/engine.ts"],
      rules: { "no-restricted-imports": restrict(noApps, noGameShell, noUiInEngine) },
    },
    {
      files: ["**/*.test.{ts,tsx}", "**/*.spec.{ts,tsx}", "**/test/**", "**/test-bun/**"],
      rules: {
        "no-console": "off",
        // `@effect/vitest` registers Effect-returning tests via `it.effect`.
        "vitest/no-standalone-expect": ["error", { additionalTestBlockFunctions: ["it.effect"] }],
      },
    },
    {
      // max-lines exemptions: cohesion beats size (house-style skill). Each
      // entry is one concern whose contents would all move together.
      files: [
        // Tests: one behaviour per case; long suites are data, not tangles.
        "**/*.test.{ts,tsx}",
        "**/*.spec.{ts,tsx}",
        // Pure card-game engine: ~30 small related functions, no I/O.
        "packages/royalty/src/engine.ts",
        // One Room actor class: attach/submit/detach plus its private helpers.
        "packages/room-server/src/room-actor.ts",
      ],
      rules: { "max-lines": "off" },
    },
    {
      files: ["apps/e2e/**"],
      rules: { "no-await-in-loop": "off" },
    },
    {
      // CLIs print to stdout.
      files: ["scripts/**", "**/scripts/**", "**/load-test/**", "turbo/generators/**"],
      rules: { "no-console": "off" },
    },
    {
      // Drizzle's client takes each schema module as a namespace object.
      files: [
        "packages/db/src/index.ts",
        "packages/auth/src/index.ts",
        "packages/room-server/src/types.ts",
        "packages/room-server/src/_test-utils.ts",
      ],
      rules: { "import/no-namespace": "off" },
    },
    {
      // Tool configs and tests excluded from their package's tsconfig are
      // outside every TS project, so tsrs resolves their imports as the
      // `error` type and reports every call on them as unsafe.
      files: ["**/{vitest,tsdown}.config.ts", "**/*.test.{ts,tsx}"],
      rules: { "typescript/no-unsafe-call": "off" },
    },
    {
      // The localStorage blob is trusted once its schema-version tag matches
      // (documented by the SAFETY comment at the cast). Removing the cast
      // needs a runtime schema for the whole serialized GameState — tracked
      // as a follow-up rather than done as lint cleanup.
      files: ["packages/royalty/src/storage.ts"],
      rules: { "typescript/no-unsafe-type-assertion": "off" },
    },
  ],
});
