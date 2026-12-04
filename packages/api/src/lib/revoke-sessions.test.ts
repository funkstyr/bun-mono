import { ORPCError } from "@orpc/server";
import { describe, expect, it } from "vitest";

import { revokeOtherSessionsKeepingCookies, revokeSessionKeepingCookies } from "./revoke-sessions";
import type { RevokeOtherSessionsRequest, RevokeSessionRequest } from "./revoke-sessions";

const CURRENT = "token-here";

const sessions = [
  { id: "s-here", token: CURRENT },
  { id: "s-phone", token: "token-phone" },
];

const listed = async () => sessions;

// better-auth's reply when the cookie cache is on: this device's cache,
// rewritten without the revoked session.
function cookieReply() {
  const headers = new Headers();
  headers.append("Set-Cookie", "better-auth.session_data=fresh; Path=/; HttpOnly");

  return { headers };
}

async function rejection(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof Error) {
      return error;
    }
  }

  throw new Error("expected a rejection");
}

describe("revokeSessionKeepingCookies", () => {
  it("revokes the session by its token and forwards better-auth's cookies", async () => {
    const seen: Array<RevokeSessionRequest> = [];
    const headers = new Headers({ Cookie: "better-auth.session_token=token-here" });
    const resHeaders = new Headers();

    const revoke = async (request: RevokeSessionRequest) => {
      seen.push(request);

      return cookieReply();
    };

    const result = await revokeSessionKeepingCookies(
      { list: listed, revoke },
      { sessionId: "s-phone", currentToken: CURRENT },
      headers,
      resHeaders,
    );

    expect(result).toEqual({ ok: true });
    expect(seen).toEqual([{ body: { token: "token-phone" }, headers, returnHeaders: true }]);
    expect(resHeaders.getSetCookie()).toEqual(["better-auth.session_data=fresh; Path=/; HttpOnly"]);
  });

  it("refuses a session that isn't the user's as not found", async () => {
    const error = await rejection(
      revokeSessionKeepingCookies(
        { list: listed, revoke: async () => cookieReply() },
        { sessionId: "s-gone", currentToken: CURRENT },
        new Headers(),
        new Headers(),
      ),
    );

    expect(error).toBeInstanceOf(ORPCError);
    expect(error).toMatchObject({ code: "NOT_FOUND", message: "Session not found" });
  });

  it("refuses to revoke the current session", async () => {
    const error = await rejection(
      revokeSessionKeepingCookies(
        { list: listed, revoke: async () => cookieReply() },
        { sessionId: "s-here", currentToken: CURRENT },
        new Headers(),
        new Headers(),
      ),
    );

    expect(error).toMatchObject({
      code: "BAD_REQUEST",
      message: "Cannot revoke the current session",
      data: { reason: "current_session" },
    });
  });
});

describe("revokeOtherSessionsKeepingCookies", () => {
  it("asks better-auth for its headers and forwards its cookies", async () => {
    const seen: Array<RevokeOtherSessionsRequest> = [];
    const headers = new Headers({ Cookie: "better-auth.session_token=token-here" });
    const resHeaders = new Headers();

    const result = await revokeOtherSessionsKeepingCookies(
      async (request) => {
        seen.push(request);

        return cookieReply();
      },
      headers,
      resHeaders,
    );

    expect(result).toEqual({ ok: true });
    expect(seen).toEqual([{ headers, returnHeaders: true }]);
    expect(resHeaders.getSetCookie()).toEqual(["better-auth.session_data=fresh; Path=/; HttpOnly"]);
  });
});
