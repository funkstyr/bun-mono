import { createMiddleware } from "@tanstack/react-start";

import { env } from "@projects/env/web";
import { authClient } from "@/lib/auth-client";

export const authMiddleware = createMiddleware().server(async ({ next, request }) => {
  // This runs on the web server, which may not reach the API at the browser's
  // URL (VITE_SERVER_URL): in docker-compose, localhost is the web container
  // itself. SERVER_URL, read at run time, is the API's URL from here.
  const serverUrl = process.env["SERVER_URL"] ?? env.VITE_SERVER_URL;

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
