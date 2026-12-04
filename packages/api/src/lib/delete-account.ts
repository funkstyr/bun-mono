import { ORPCError } from "@orpc/server";

import { forwardSetCookies } from "./forward-set-cookies";

// What `account.deleteAccount` asks of better-auth's `auth.api.deleteUser`.
export type DeleteAccountRequest = {
  body: Record<string, never>;
  headers: Headers;
  returnHeaders: true;
};

export type DeleteAccountCall = (request: DeleteAccountRequest) => Promise<{ headers: Headers }>;

// Deletes the signed-in user once they've typed their username (any case).
// better-auth answers with every session cookie expired; copying them onto
// `resHeaders` leaves the browser holding no session.
export async function deleteAccountClearingSession(
  call: DeleteAccountCall,
  { confirmation, username }: { confirmation: string; username: string | null | undefined },
  headers: Headers,
  resHeaders: Headers,
): Promise<{ ok: true }> {
  if (!username) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Account has no username to confirm against",
    });
  }

  if (confirmation.toLowerCase() !== username.toLowerCase()) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Confirmation does not match your username",
      data: { field: "confirmation", reason: "mismatch" },
    });
  }

  const result = await call({ body: {}, headers, returnHeaders: true });

  forwardSetCookies(result.headers, resHeaders);

  return { ok: true };
}
