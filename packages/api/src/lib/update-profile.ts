import { ORPCError } from "@orpc/server";

import { forwardSetCookies } from "./forward-set-cookies";

export type UpdateProfileInput = {
  name: string;
  username: string;
};

// What `account.updateProfile` asks of better-auth's `auth.api.updateUser`.
export type UpdateProfileRequest = {
  body: UpdateProfileInput & { displayUsername: string };
  headers: Headers;
  returnHeaders: true;
};

export type UpdateProfileCall = (request: UpdateProfileRequest) => Promise<{ headers: Headers }>;

// better-auth answers a profile update with the session cookie and, when
// `session.cookieCache` is on, a cookie cache holding the new name. Copying
// them onto `resHeaders` keeps this device's cached session current.
export async function updateProfileKeepingSession(
  call: UpdateProfileCall,
  input: UpdateProfileInput,
  headers: Headers,
  resHeaders: Headers,
): Promise<{ ok: true }> {
  try {
    const result = await call({
      body: { name: input.name, username: input.username, displayUsername: input.username },
      headers,
      returnHeaders: true,
    });

    forwardSetCookies(result.headers, resHeaders);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const lower = message.toLowerCase();

    if (
      lower.includes("username") &&
      (lower.includes("taken") || lower.includes("exist") || lower.includes("already"))
    ) {
      throw new ORPCError("CONFLICT", {
        message: "That username is already taken",
        data: { field: "username", reason: "taken" },
      });
    }

    throw error;
  }

  return { ok: true };
}
