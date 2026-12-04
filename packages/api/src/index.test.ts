import { call, ORPCError } from "@orpc/server";
import { describe, expect, it } from "vitest";

import type { Context } from "./context";
import { protectedProcedure } from "./index";

type Session = NonNullable<Context["session"]>;

const at = new Date("2026-01-01T00:00:00Z");

const signedInSession: Session = {
  session: {
    id: "session-1",
    token: "token-1",
    userId: "user-1",
    expiresAt: new Date("2026-02-01T00:00:00Z"),
    createdAt: at,
    updatedAt: at,
    ipAddress: null,
    userAgent: null,
  },
  user: {
    id: "user-1",
    name: "Pat",
    email: "pat@test.local",
    emailVerified: false,
    image: null,
    createdAt: at,
    updatedAt: at,
    username: "pat",
    displayUsername: "pat",
  },
};

function contextWith(session: Session | null): Context {
  return { session, headers: new Headers(), resHeaders: new Headers() };
}

const echoContext = protectedProcedure.handler(({ context }) => context);

describe("protectedProcedure", () => {
  it("refuses a call with no session as UNAUTHORIZED", async () => {
    let error: unknown;

    try {
      await call(echoContext, undefined, { context: contextWith(null) });
    } catch (error_) {
      error = error_;
    }

    expect(error).toBeInstanceOf(ORPCError);
    expect(error).toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("hands the handler the session, request headers and response headers", async () => {
    const context = contextWith(signedInSession);

    const seen = await call(echoContext, undefined, { context });

    expect(seen.session).toBe(signedInSession);
    expect(seen.headers).toBe(context.headers);
    expect(seen.resHeaders).toBe(context.resHeaders);
  });
});
