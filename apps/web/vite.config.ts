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

export default defineConfig({
  plugins: [tailwindcss(), tanstackStart(), viteReact(), ...redactPlugins],
  server: {
    port: 3001,
  },
  ssr: {
    noExternal: true,
  },
  resolve: {
    tsconfigPaths: true,
  },
});
