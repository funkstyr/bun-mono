import { defineConfig } from "tsdown";

// Kept out of the bundle. @libsql/client loads a native binding by platform,
// so the image installs it as a package. The rest are database drivers that
// better-auth and kysely import only when configured for them; this server
// never is.
const external = ["@libsql/client", "better-sqlite3", "mysql2", "pg", "tarn", "tedious"];

const isExternal = (id: string): boolean =>
  external.some((name) => id === name || id.startsWith(`${name}/`));

export default defineConfig({
  // migrate.ts runs before index.ts in the container (see Dockerfile).
  entry: ["./src/index.ts", "./src/migrate.ts"],
  format: "esm",
  outDir: "./dist",
  clean: true,
  // Everything else is bundled, so the image needs no other node_modules.
  deps: {
    neverBundle: external.map((name) => new RegExp(`^${name}(/|$)`)),
    alwaysBundle: (id) => !isExternal(id),
    onlyBundle: false,
  },
});
