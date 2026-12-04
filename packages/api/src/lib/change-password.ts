import { ORPCError } from "@orpc/server";

import { forwardSetCookies } from "./forward-set-cookies";

export type ChangePasswordInput = {
  currentPassword: string;
  newPassword: string;
};

// What `account.changePassword` asks of better-auth's `auth.api.changePassword`.
export type ChangePasswordRequest = {
  body: ChangePasswordInput & { revokeOtherSessions: true };
  headers: Headers;
  returnHeaders: true;
};

export type ChangePasswordCall = (request: ChangePasswordRequest) => Promise<{ headers: Headers }>;

// Revoking the other sessions revokes this one too: better-auth deletes every
// session and issues this device a new one as `Set-Cookie`. Copying that onto
// `resHeaders` keeps this device signed in.
export async function changePasswordKeepingSession(
  call: ChangePasswordCall,
  input: ChangePasswordInput,
  headers: Headers,
  resHeaders: Headers,
): Promise<{ ok: true }> {
  try {
    const result = await call({
      body: { ...input, revokeOtherSessions: true },
      headers,
      returnHeaders: true,
    });

    forwardSetCookies(result.headers, resHeaders);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    if (message.toLowerCase().includes("invalid password")) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Current password is incorrect",
        data: { field: "currentPassword", reason: "invalid" },
      });
    }

    throw error;
  }

  return { ok: true };
}
