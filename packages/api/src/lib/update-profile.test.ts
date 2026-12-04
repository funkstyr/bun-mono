import { ORPCError } from "@orpc/server";
import { describe, expect, it } from "vitest";

import { updateProfileKeepingSession } from "./update-profile";
import type { UpdateProfileRequest } from "./update-profile";

const input = { name: "Pat Example", username: "Pat_Example" };

// better-auth's reply to a successful update: the session cookie, and the
// cookie cache rewritten with the new name when `session.cookieCache` is on.
function refreshesSession(seen: Array<UpdateProfileRequest>) {
  return (request: UpdateProfileRequest) => {
    seen.push(request);

    const headers = new Headers();
    headers.append("Set-Cookie", "better-auth.session_token=same; Path=/; HttpOnly");
    headers.append("Set-Cookie", "better-auth.session_data=new-name; Path=/; HttpOnly");

    return Promise.resolve({ headers });
  };
}

function fails(error: Error) {
  return async (_request: UpdateProfileRequest): Promise<{ headers: Headers }> => {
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

describe("updateProfileKeepingSession", () => {
  it("asks better-auth to rename the user and return its headers", async () => {
    const seen: Array<UpdateProfileRequest> = [];
    const requestHeaders = new Headers({ Cookie: "better-auth.session_token=same" });

    await updateProfileKeepingSession(refreshesSession(seen), input, requestHeaders, new Headers());

    expect(seen).toEqual([
      {
        body: { name: "Pat Example", username: "Pat_Example", displayUsername: "Pat_Example" },
        headers: requestHeaders,
        returnHeaders: true,
      },
    ]);
  });

  it("sends each of better-auth's session cookies on the response", async () => {
    const resHeaders = new Headers();

    const result = await updateProfileKeepingSession(
      refreshesSession([]),
      input,
      new Headers(),
      resHeaders,
    );

    expect(result).toEqual({ ok: true });
    expect(resHeaders.getSetCookie()).toEqual([
      "better-auth.session_token=same; Path=/; HttpOnly",
      "better-auth.session_data=new-name; Path=/; HttpOnly",
    ]);
  });

  it.each(["Username is already taken. Please try another.", "Username already exists"])(
    "reports %j as a taken-username conflict",
    async (message) => {
      const resHeaders = new Headers();

      const error = await rejection(
        updateProfileKeepingSession(fails(new Error(message)), input, new Headers(), resHeaders),
      );

      expect(error).toBeInstanceOf(ORPCError);
      expect(error).toMatchObject({
        code: "CONFLICT",
        message: "That username is already taken",
        data: { field: "username", reason: "taken" },
      });
      expect(resHeaders.getSetCookie()).toEqual([]);
    },
  );

  it("passes any other failure through unchanged", async () => {
    const failure = new Error("database is locked");

    const error = await rejection(
      updateProfileKeepingSession(fails(failure), input, new Headers(), new Headers()),
    );

    expect(error).toBe(failure);
  });
});
