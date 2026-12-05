import { createMiddleware } from "@tanstack/react-start";

import { env } from "@projects/env/web";
import { authClient } from "@/lib/auth-client";

import { authServerUrl } from "./auth-server-url";

export const authMiddleware = createMiddleware().server(async ({ next, request }) => {
  const serverUrl = authServerUrl(process.env, env.VITE_SERVER_URL);

  const session = await authClient.getSession({
    fetchOptions: {
      baseURL: `${serverUrl}/api/auth`,
      headers: request.headers,
      throw: true,
    },
  });

  return next({
    context: { session },
  });
});
