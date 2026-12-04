import { ORPCError } from "@orpc/server";
import { describe, expect, it } from "vitest";

import { changePasswordKeepingSession } from "./change-password";
import type { ChangePasswordRequest } from "./change-password";

const input = { currentPassword: "old-password", newPassword: "new-password" };

// better-auth's reply to a successful change: this device's new session cookie.
function issuesNewSession(seen: Array<ChangePasswordRequest>) {
  return (request: ChangePasswordRequest) => {
    seen.push(request);

    const headers = new Headers();
    headers.append("Set-Cookie", "better-auth.session_token=new; Path=/; HttpOnly");

    return Promise.resolve({ headers });
  };
}

function fails(error: Error) {
  return async (_request: ChangePasswordRequest): Promise<{ headers: Headers }> => {
    throw error;
  };
}

async function rejection(promise: Promise<{ ok: true }>): Promise<Error> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof Error) {
      return error;
    }
  }

  throw new Error("expected a rejection");
}

describe("changePasswordKeepingSession", () => {
  it("asks better-auth to revoke the other sessions and return its headers", async () => {
    const seen: Array<ChangePasswordRequest> = [];
    const requestHeaders = new Headers({ Cookie: "better-auth.session_token=old" });

    await changePasswordKeepingSession(
      issuesNewSession(seen),
      input,
      requestHeaders,
      new Headers(),
    );

    expect(seen).toEqual([
      {
        body: { ...input, revokeOtherSessions: true },
        headers: requestHeaders,
        returnHeaders: true,
      },
    ]);
  });

  it("sends this device's new session cookie on the response", async () => {
    const resHeaders = new Headers();

    const result = await changePasswordKeepingSession(
      issuesNewSession([]),
      input,
      new Headers(),
      resHeaders,
    );

    expect(result).toEqual({ ok: true });
    expect(resHeaders.getSetCookie()).toEqual(["better-auth.session_token=new; Path=/; HttpOnly"]);
  });

  it("reports a wrong current password as a currentPassword field error", async () => {
    const resHeaders = new Headers();

    const error = await rejection(
      changePasswordKeepingSession(
        fails(new Error("Invalid password")),
        input,
        new Headers(),
        resHeaders,
      ),
    );

    expect(error).toBeInstanceOf(ORPCError);
    expect(error).toMatchObject({
      code: "BAD_REQUEST",
      data: { field: "currentPassword", reason: "invalid" },
    });
    expect(resHeaders.getSetCookie()).toEqual([]);
  });

  it("passes any other failure through unchanged", async () => {
    const failure = new Error("database is locked");

    const error = await rejection(
      changePasswordKeepingSession(fails(failure), input, new Headers(), new Headers()),
    );

    expect(error).toBe(failure);
  });
});
