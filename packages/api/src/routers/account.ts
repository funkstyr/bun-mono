import { ORPCError } from "@orpc/server";
import { type } from "arktype";

import { auth } from "@projects/auth";
import { renameMemberEverywhere } from "@projects/room-server/room-registry";

import { protectedProcedure } from "../index";
import { changePasswordKeepingSession } from "../lib/change-password";
import { deleteAccountClearingSession } from "../lib/delete-account";
import { parseUserAgent } from "../lib/parse-user-agent";
import {
  revokeOtherSessionsKeepingCookies,
  revokeSessionKeepingCookies,
} from "../lib/revoke-sessions";
import { updateProfileKeepingSession } from "../lib/update-profile";
import { validateUsername } from "../lib/validate-username";

export const updateProfileInput = type({
  name: "string >= 2",
  username: "string",
});

const updateProfile = protectedProcedure
  .input(updateProfileInput)
  .handler(async ({ context, input }) => {
    const result = validateUsername(input.username);

    if (!result.ok) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Invalid username",
        data: { field: "username", reason: result.reason },
      });
    }

    const saved = await updateProfileKeepingSession(
      (request) => auth.api.updateUser(request),
      input,
      context.headers,
      context.resHeaders,
    );

    // Rooms this User is in (and in memory) show the new name live.
    renameMemberEverywhere(context.session.user.id, input.name);

    return saved;
  });

const listSessions = protectedProcedure.handler(async ({ context }) => {
  const sessions = await auth.api.listSessions({ headers: context.headers });
  const currentToken = context.session.session.token;

  const rows = sessions.map((s) => {
    const ua = parseUserAgent(s.userAgent ?? null);

    return {
      id: s.id,
      device: ua.device,
      browser: ua.browser,
      os: ua.os,
      ipAddress: s.ipAddress ?? null,
      lastActiveAt: s.updatedAt,
      isCurrent: s.token === currentToken,
    };
  });

  rows.sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) {
      return a.isCurrent ? -1 : 1;
    }

    return new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime();
  });

  return rows;
});

export const revokeSessionInput = type({ sessionId: "string" });

const revokeSession = protectedProcedure.input(revokeSessionInput).handler(({ context, input }) =>
  revokeSessionKeepingCookies(
    {
      list: () => auth.api.listSessions({ headers: context.headers }),
      revoke: (request) => auth.api.revokeSession(request),
    },
    { sessionId: input.sessionId, currentToken: context.session.session.token },
    context.headers,
    context.resHeaders,
  ),
);

const revokeOtherSessions = protectedProcedure.handler(({ context }) =>
  revokeOtherSessionsKeepingCookies(
    (request) => auth.api.revokeOtherSessions(request),
    context.headers,
    context.resHeaders,
  ),
);

export const changePasswordInput = type({
  currentPassword: "string >= 1",
  newPassword: "string >= 8",
});

const changePassword = protectedProcedure
  .input(changePasswordInput)
  .handler(({ context, input }) =>
    changePasswordKeepingSession(
      (request) => auth.api.changePassword(request),
      input,
      context.headers,
      context.resHeaders,
    ),
  );

export const deleteAccountInput = type({ confirmation: "string >= 1" });

const deleteAccount = protectedProcedure
  .input(deleteAccountInput)
  .handler(({ context, input }) =>
    deleteAccountClearingSession(
      (request) => auth.api.deleteUser(request),
      { confirmation: input.confirmation, username: context.session.user.username },
      context.headers,
      context.resHeaders,
    ),
  );

export const accountRouter = {
  updateProfile,
  listSessions,
  revokeSession,
  revokeOtherSessions,
  changePassword,
  deleteAccount,
};
