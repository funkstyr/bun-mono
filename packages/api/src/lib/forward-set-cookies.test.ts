import { describe, expect, it } from "vitest";

import { forwardSetCookies } from "./forward-set-cookies";

describe("forwardSetCookies", () => {
  it("copies every Set-Cookie, unmerged, onto the response headers", () => {
    const from = new Headers();
    from.append("Set-Cookie", "session_token=new; Path=/; HttpOnly");
    from.append("Set-Cookie", "session_data=; Max-Age=0; Path=/");
    from.set("Content-Type", "application/json");
    const to = new Headers();

    forwardSetCookies(from, to);

    expect(to.getSetCookie()).toEqual([
      "session_token=new; Path=/; HttpOnly",
      "session_data=; Max-Age=0; Path=/",
    ]);
    expect(to.has("Content-Type")).toBe(false);
  });
});
