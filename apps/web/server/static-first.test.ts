import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

import { staticFirst } from "./static-first";

let clientDir: string;

const ssr = async (request: Request) => new Response(`ssr ${new URL(request.url).pathname}`);

beforeAll(async () => {
  clientDir = await mkdtemp(join(tmpdir(), "web-client-"));
  await mkdir(join(clientDir, "assets"));
  await writeFile(join(clientDir, "assets", "app-abc123.js"), "console.log(1)");
  await writeFile(join(clientDir, "robots.txt"), "User-agent: *");
});

const get = (path: string, init?: RequestInit) =>
  staticFirst(clientDir, ssr)(new Request(`http://web.test${path}`, init));

describe("staticFirst", () => {
  it("serves a built asset with its type, cached for good", async () => {
    const response = await get("/assets/app-abc123.js");

    expect(await response.text()).toBe("console.log(1)");
    expect(response.headers.get("content-type")).toBe("text/javascript; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
  });

  it("serves a public file without the long cache", async () => {
    const response = await get("/robots.txt");

    expect(await response.text()).toBe("User-agent: *");
    expect(response.headers.get("cache-control")).toBeNull();
  });

  it("renders every other path on the server: the root, deep routes, missing files", async () => {
    for (const path of ["/", "/royalty/m/abc", "/assets/missing.js", "/assets"]) {
      // eslint-disable-next-line no-await-in-loop -- one request at a time reads plainly
      expect(await (await get(path)).text()).toBe(`ssr ${path}`);
    }
  });

  it("never reads outside the client build", async () => {
    const response = await get("/%2e%2e/%2e%2e/etc/passwd");

    expect(await response.text()).toMatch(/^ssr /);
  });

  it("leaves non-GET requests (server functions) to the server", async () => {
    const response = await get("/robots.txt", { method: "POST" });

    expect(await response.text()).toBe("ssr /robots.txt");
  });
});
