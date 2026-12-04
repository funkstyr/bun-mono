import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { resolve as resolvePath } from "node:path";

import { freePort } from "./free-port";

describe("freePort", () => {
  it("returns a port the next server can bind", async () => {
    const port = await freePort();

    expect(port).toBeGreaterThan(0);

    const server = Bun.serve({ port, fetch: () => new Response("ok") });

    try {
      expect(server.port).toBe(port);
    } finally {
      await server.stop(true);
    }
  });

  it("keeps every integration test off a hard-coded port", () => {
    const testDir = import.meta.dirname;

    const hardCoded = readdirSync(testDir)
      .filter((file) => file.endsWith(".ts"))
      .filter((file) =>
        /port:\s*[1-9]|PORT\s*=\s*\d/.test(readFileSync(resolvePath(testDir, file), "utf8")),
      );

    expect(hardCoded).toEqual([]);
  });
});
