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

describe("isAllowedOrigin with a wildcard entry", () => {
  const allowed = ["https://funkstyr.me", "https://*-projects-static.acme.workers.dev"];

  it("accepts an origin whose wildcard part is one DNS label", () => {
    expect(isAllowedOrigin("https://pr-157-projects-static.acme.workers.dev", allowed)).toBe(true);
  });

  it("still accepts an exact entry listed beside a wildcard", () => {
    expect(isAllowedOrigin("https://funkstyr.me", allowed)).toBe(true);
  });

  it("rejects an empty wildcard part", () => {
    expect(isAllowedOrigin("https://-projects-static.acme.workers.dev", allowed)).toBe(false);
  });

  it("rejects a wildcard part spanning a dot (a deeper subdomain)", () => {
    expect(isAllowedOrigin("https://evil.pr-1-projects-static.acme.workers.dev", allowed)).toBe(
      false,
    );
  });

  it("rejects another scheme", () => {
    expect(isAllowedOrigin("http://pr-157-projects-static.acme.workers.dev", allowed)).toBe(false);
  });

  it("rejects an added port", () => {
    expect(isAllowedOrigin("https://pr-157-projects-static.acme.workers.dev:8443", allowed)).toBe(
      false,
    );
  });

  it("rejects another Worker or subdomain", () => {
    expect(isAllowedOrigin("https://pr-157-projects-rooms.acme.workers.dev", allowed)).toBe(false);
    expect(isAllowedOrigin("https://pr-157-projects-static.evil.workers.dev", allowed)).toBe(false);
  });

  it("rejects characters that can't appear in a DNS label", () => {
    expect(isAllowedOrigin("https://pr_157-projects-static.acme.workers.dev", allowed)).toBe(false);
    expect(isAllowedOrigin("https://a@b-projects-static.acme.workers.dev", allowed)).toBe(false);
  });

  it("never matches an entry with more than one wildcard", () => {
    expect(isAllowedOrigin("https://a-b.acme.workers.dev", ["https://*-*.acme.workers.dev"])).toBe(
      false,
    );
  });

  it("rejects a handshake with no Origin header", () => {
    expect(isAllowedOrigin(null, allowed)).toBe(false);
  });
});
