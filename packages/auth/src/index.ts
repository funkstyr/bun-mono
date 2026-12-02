import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins";

import { db } from "@projects/db";
import * as schema from "@projects/db/schema/auth";
import { env } from "@projects/env/server";

import { reservedUsernames } from "./reserved-usernames";

const reservedSet = new Set(reservedUsernames.map((w) => w.toLowerCase()));

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "sqlite",

    schema,
  }),
  trustedOrigins: [env.CORS_ORIGIN],
  emailAndPassword: {
    enabled: true,
  },
  user: {
    deleteUser: {
      enabled: true,
    },
  },
  advanced: {
    defaultCookieAttributes: {
      sameSite: "none",
      secure: true,
      httpOnly: true,
    },
  },
  plugins: [
    username({
      usernameValidator: (value) => !reservedSet.has(value.toLowerCase()),
    }),
  ],
});
