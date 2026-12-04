import { ORPCError } from "@orpc/server";
import { describe, expect, it } from "vitest";

import { deleteAccountClearingSession } from "./delete-account";
import type { DeleteAccountRequest } from "./delete-account";

// better-auth's reply to a deleted user: every session cookie expired.
function clearsCookies(seen: Array<DeleteAccountRequest>) {
  return async (request: DeleteAccountRequest) => {
    seen.push(request);

    const headers = new Headers();
    headers.append("Set-Cookie", "better-auth.session_token=; Max-Age=0; Path=/");
    headers.append("Set-Cookie", "better-auth.session_data=; Max-Age=0; Path=/");

    return { headers };
  };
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

describe("deleteAccountClearingSession", () => {
  it("deletes the user once the confirmation matches, in any case, and clears the cookies", async () => {
    const seen: Array<DeleteAccountRequest> = [];
    const headers = new Headers({ Cookie: "better-auth.session_token=t" });
    const resHeaders = new Headers();

    const result = await deleteAccountClearingSession(
      clearsCookies(seen),
      { confirmation: "PAT_example", username: "Pat_Example" },
      headers,
      resHeaders,
    );

    expect(result).toEqual({ ok: true });
    expect(seen).toEqual([{ body: {}, headers, returnHeaders: true }]);
    expect(resHeaders.getSetCookie()).toEqual([
      "better-auth.session_token=; Max-Age=0; Path=/",
      "better-auth.session_data=; Max-Age=0; Path=/",
    ]);
  });

  it("refuses a confirmation that doesn't match the username, deleting nothing", async () => {
    const seen: Array<DeleteAccountRequest> = [];

    const error = await rejection(
      deleteAccountClearingSession(
        clearsCookies(seen),
        { confirmation: "someone", username: "Pat_Example" },
        new Headers(),
        new Headers(),
      ),
    );

    expect(error).toBeInstanceOf(ORPCError);
    expect(error).toMatchObject({
      code: "BAD_REQUEST",
      message: "Confirmation does not match your username",
      data: { field: "confirmation", reason: "mismatch" },
    });
    expect(seen).toEqual([]);
  });

  it("refuses an account with no username to confirm against", async () => {
    const error = await rejection(
      deleteAccountClearingSession(
        clearsCookies([]),
        { confirmation: "anything", username: null },
        new Headers(),
        new Headers(),
      ),
    );

    expect(error).toMatchObject({
      code: "BAD_REQUEST",
      message: "Account has no username to confirm against",
    });
  });
});
