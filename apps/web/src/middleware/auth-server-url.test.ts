import { describe, expect, it } from "vitest";

import { authServerUrl } from "./auth-server-url";

describe("authServerUrl", () => {
  it("uses the run-time SERVER_URL when it is set", () => {
    expect(authServerUrl({ SERVER_URL: "http://server:3000" }, "http://localhost:3001")).toBe(
      "http://server:3000",
    );
  });

  it("falls back to the browser's URL when SERVER_URL is unset", () => {
    expect(authServerUrl({}, "http://localhost:3001")).toBe("http://localhost:3001");
  });

  it("falls back when SERVER_URL is empty", () => {
    expect(authServerUrl({ SERVER_URL: "" }, "http://localhost:3001")).toBe(
      "http://localhost:3001",
    );
  });
});
