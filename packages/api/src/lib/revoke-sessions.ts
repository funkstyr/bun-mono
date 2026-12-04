import { ORPCError } from "@orpc/server";

import { forwardSetCookies } from "./forward-set-cookies";

// A session as `auth.api.listSessions` lists it, as far as revoking reads it.
export type ListedSession = { id: string; token: string };

// What `account.revokeSession` asks of better-auth's `auth.api.revokeSession`.
export type RevokeSessionRequest = {
  body: { token: string };
  headers: Headers;
  returnHeaders: true;
};

// What `account.revokeOtherSessions` asks of `auth.api.revokeOtherSessions`.
export type RevokeOtherSessionsRequest = { headers: Headers; returnHeaders: true };

export type RevokeSessionCalls = {
  list: () => Promise<ReadonlyArray<ListedSession>>;
  revoke: (request: RevokeSessionRequest) => Promise<{ headers: Headers }>;
};

export type RevokeOtherSessionsCall = (
  request: RevokeOtherSessionsRequest,
) => Promise<{ headers: Headers }>;

// Revokes one of the user's other sessions. When `session.cookieCache` is on,
// better-auth answers with this device's cookies rewritten; copying them onto
// `resHeaders` keeps its cached session current.
export async function revokeSessionKeepingCookies(
  calls: RevokeSessionCalls,
  { sessionId, currentToken }: { sessionId: string; currentToken: string },
  headers: Headers,
  resHeaders: Headers,
): Promise<{ ok: true }> {
  const target = (await calls.list()).find((s) => s.id === sessionId);

  if (!target) {
    throw new ORPCError("NOT_FOUND", { message: "Session not found" });
  }

  if (target.token === currentToken) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Cannot revoke the current session",
      data: { reason: "current_session" },
    });
  }

  const result = await calls.revoke({
    body: { token: target.token },
    headers,
    returnHeaders: true,
  });

  forwardSetCookies(result.headers, resHeaders);

  return { ok: true };
}

// Revokes every session but this device's, forwarding better-auth's cookies
// as `revokeSessionKeepingCookies` does.
export async function revokeOtherSessionsKeepingCookies(
  call: RevokeOtherSessionsCall,
  headers: Headers,
  resHeaders: Headers,
): Promise<{ ok: true }> {
  const result = await call({ headers, returnHeaders: true });

  forwardSetCookies(result.headers, resHeaders);

  return { ok: true };
}
