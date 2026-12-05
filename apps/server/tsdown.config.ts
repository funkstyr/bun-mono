import { defineConfig } from "tsdown";

export default defineConfig({
  // migrate.ts runs before index.ts in the container (see Dockerfile).
  entry: ["./src/index.ts", "./src/migrate.ts"],
  format: "esm",
  outDir: "./dist",
  clean: true,
  deps: { alwaysBundle: [/@projects\/.*/] },
});
