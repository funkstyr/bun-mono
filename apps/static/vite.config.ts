import { precompile } from "@ark/aot/unplugin";
import tailwindcss from "@tailwindcss/vite";
import { redact } from "@tanstack/redact/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { writeFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import type { Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// Where the site is served from: `/projects/` on GitHub Pages (the default,
// also what e2e and `serve` use), `/` on a Preview. Vite's base, the router's
// basepath (via `import.meta.env.BASE_URL`), the Pages 404 redirect and the
// PWA scope all follow it. A `VITE_` name so Turbo's build cache keys on it.
const BASE = normalizeBase(process.env["VITE_BASE_PATH"] ?? "/projects/");

// SAFETY: @tanstack/redact/vite types its plugin factory as `any`, but it
// returns an array of named Vite plugins (`redact`, `redact:canonical-imports`, …).
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the factory is typed `any` upstream
const redactPlugins = redact() as Array<Plugin>;

const REDIRECT_SCRIPT = `<script>
  // Single Page Apps for GitHub Pages — https://github.com/rafgraph/spa-github-pages — MIT
  var pathSegmentsToKeep = ${BASE.split("/").filter(Boolean).length};
  var l = window.location;
  l.replace(
    l.protocol + '//' + l.hostname + (l.port ? ':' + l.port : '') +
    l.pathname.split('/').slice(0, 1 + pathSegmentsToKeep).join('/') + '/?/' +
    l.pathname.slice(1).split('/').slice(pathSegmentsToKeep).join('/').replace(/&/g, '~and~') +
    (l.search ? '&' + l.search.slice(1).replace(/&/g, '~and~') : '') +
    l.hash
  );
</script>`;

function normalizeBase(base: string): string {
  const trimmed = base.replaceAll(/^\/+|\/+$/g, "");

  return trimmed === "" ? "/" : `/${trimmed}/`;
}

function spaGithubPagesFallback(): Plugin {
  return {
    name: "spa-github-pages-fallback",
    apply: "build",
    closeBundle() {
      const outDir = resolve(process.cwd(), "dist");
      const indexHtml = readFileSync(resolve(outDir, "index.html"), "utf8");
      const fourOhFour = indexHtml.replace(/<head>/, `<head>\n  ${REDIRECT_SCRIPT}`);
      writeFileSync(resolve(outDir, "404.html"), fourOhFour);
    },
  };
}

export default defineConfig({
  base: BASE,
  plugins: [
    tailwindcss(),
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    // Each arktype Type becomes a standalone validator at build time, so the
    // parser doesn't ship; it goes after the router, before React.
    precompile.vite(),
    viteReact(),
    ...redactPlugins,
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["favicon.png", "pwa-icon.svg"],
      manifest: {
        name: "Project Showcase",
        short_name: "Projects",
        description:
          "Project Showcase: static builds of the monorepo apps (royalty, tic-tac-toe, workout timer, idle RPG).",
        id: BASE,
        start_url: BASE,
        scope: BASE,
        display: "standalone",
        background_color: "#0a0a0a",
        theme_color: "#0a0a0a",
        icons: [
          {
            src: "pwa-icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        navigateFallback: "index.html",
        navigateFallbackDenylist: [/^\/[^/]+\.[a-z0-9]+$/i],
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff,woff2}"],
        cleanupOutdatedCaches: true,
      },
    }),
    spaGithubPagesFallback(),
  ],
  resolve: {
    tsconfigPaths: true,
  },
});
