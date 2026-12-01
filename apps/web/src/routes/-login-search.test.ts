import { describe, expect, it } from "vitest";

import { loginSearchSchema } from "./-login-search";

describe("loginSearchSchema", () => {
  it("accepts a same-origin path", () => {
    expect(loginSearchSchema({ redirect: "/chat/r/abc" })).toEqual({ redirect: "/chat/r/abc" });
  });

  it("accepts the root path", () => {
    expect(loginSearchSchema({ redirect: "/" })).toEqual({ redirect: "/" });
  });

  it("rejects a protocol-relative URL (the History API would treat // as a remote origin)", () => {
    expect(loginSearchSchema({ redirect: "//evil.com" })).toEqual({});
    expect(loginSearchSchema({ redirect: "//evil.com/path" })).toEqual({});
  });

  it(String.raw`rejects the rarer /\ protocol-relative form`, () => {
    expect(loginSearchSchema({ redirect: String.raw`/\evil.com` })).toEqual({});
  });

  it("rejects absolute http(s) URLs", () => {
    expect(loginSearchSchema({ redirect: "https://evil.com/path" })).toEqual({});
    expect(loginSearchSchema({ redirect: "http://evil.com" })).toEqual({});
  });

  it("rejects scheme-like values", () => {
    expect(loginSearchSchema({ redirect: "javascript:alert(1)" })).toEqual({});
    expect(loginSearchSchema({ redirect: "data:text/html,foo" })).toEqual({});
  });

  it("rejects non-string redirect values", () => {
    expect(loginSearchSchema({ redirect: 42 })).toEqual({});
    expect(loginSearchSchema({ redirect: ["/foo"] })).toEqual({});
    expect(loginSearchSchema({ redirect: null })).toEqual({});
  });

  it("returns an empty object when redirect is missing", () => {
    expect(loginSearchSchema({})).toEqual({});
  });
});
