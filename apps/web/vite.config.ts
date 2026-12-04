import { precompile } from "@ark/aot/unplugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { redact } from "@tanstack/redact/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

// SAFETY: @tanstack/redact/vite types its plugin factory as `any`, but it
// returns an array of named Vite plugins (`redact`, `redact:canonical-imports`, …).
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the factory is typed `any` upstream
const redactPlugins = redact() as Array<Plugin>;

// Redact needs every server dependency inlined, to rewrite its React imports
// (ADR-0012). But `vite dev` evaluates inlined code as ESM, so a CommonJS
// package throws `module is not defined` (#196). These are the CommonJS ones
// /ai reaches: ai → @ai-sdk/gateway → @vercel/oidc, @ai-sdk/react → throttleit,
// streamdown → unified → extend, and micromark's development build → debug.
// None imports React, so in dev Node loads them natively. The build converts
// CommonJS itself and keeps them bundled, so the server output needs no
// node_modules. apps/e2e's global teardown fails the run on a new one.
const DEV_SSR_COMMON_JS = ["@vercel/oidc", "throttleit", "debug", "extend"];

export default defineConfig(({ command }) => ({
  // precompile turns each arktype Type into a standalone validator at build
  // time, so the parser doesn't ship; it goes after the router, before React.
  plugins: [tailwindcss(), tanstackStart(), precompile.vite(), viteReact(), ...redactPlugins],
  server: {
    port: 3001,
  },
  ssr: {
    noExternal: true,
    external: command === "serve" ? DEV_SSR_COMMON_JS : [],
  },
  resolve: {
    tsconfigPaths: true,
  },
}));
