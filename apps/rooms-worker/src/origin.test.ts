import { describe, expect, it } from "vitest";

import { isAllowedOrigin, parseAllowedOrigins } from "./origin";

describe("parseAllowedOrigins", () => {
  it("splits a comma-separated list and trims each origin", () => {
    expect(parseAllowedOrigins(" https://funkstyr.me , http://localhost:5173 ")).toEqual([
      "https://funkstyr.me",
      "http://localhost:5173",
    ]);
  });

  it("drops empty entries", () => {
    expect(parseAllowedOrigins("https://funkstyr.me,,")).toEqual(["https://funkstyr.me"]);
  });

  it("allows nothing when unset", () => {
    expect(parseAllowedOrigins(undefined)).toEqual([]);
  });
});

describe("isAllowedOrigin", () => {
  const allowed = ["https://funkstyr.me", "http://funkstyr.me"];

  it("accepts a listed origin", () => {
    expect(isAllowedOrigin("https://funkstyr.me", allowed)).toBe(true);
  });

  it("rejects another site", () => {
    expect(isAllowedOrigin("https://evil.example", allowed)).toBe(false);
  });

  it("rejects a lookalike host that only starts with a listed origin", () => {
    expect(isAllowedOrigin("https://funkstyr.me.evil.example", allowed)).toBe(false);
  });

  it("rejects a handshake with no Origin header", () => {
    expect(isAllowedOrigin(null, allowed)).toBe(false);
  });
});
