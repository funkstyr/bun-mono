import { auth } from "@projects/auth";

// Only the incoming request is read, so any Hono `Context` (whatever its
// env/path generics) satisfies this without widening through `any`.
export type CreateContextOptions = {
  context: { req: { raw: Request } };
};

export async function createContext({ context }: CreateContextOptions) {
  const headers = context.req.raw.headers;
  const session = await auth.api.getSession({ headers });

  return {
    session,
    headers,
    // Headers to add to this call's response. The server's oRPC handlers run
    // `ResponseHeadersPlugin`, which merges them in (e.g. a new session cookie).
    resHeaders: new Headers(),
  };
}

export type Context = Awaited<ReturnType<typeof createContext>>;
