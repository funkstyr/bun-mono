import { Cache, Context, Data, Effect, Exit } from "effect";

import type { AuthRevalidator } from "./types";

// Per-connection cache window for better-auth session lookups. The actor
// re-validates the handshake cookie on every Member intent, but a hot
// chatter would otherwise hammer the auth layer; one validate every ~60s
// is good enough to demote a revoked session before the User does any
// observable damage (their next-but-one send fails).
const AUTH_REVALIDATE_TTL_MS = 60_000;

// Upper bound on cached connections per actor. Eviction only costs an extra
// session lookup, never correctness.
const AUTH_CACHE_CAPACITY = 4096;

export class AuthLookupFailed extends Data.TaggedError("AuthLookupFailed")<{
  readonly cause: unknown;
}> {}

// The connection's own revalidator, supplied at each `check` so the cache can
// be keyed by `connectionId` (a `Connection` object is mutable and compared
// structurally by Effect, so it can't be the key).
class ConnectionRevalidator extends Context.Service<ConnectionRevalidator, AuthRevalidator>()(
  "room-server/ConnectionRevalidator",
) {}

type SessionLookup = { userId: string } | null;

export type SessionCheck = "valid" | "lost";

export class SessionRevalidator {
  private readonly cache: Cache.Cache<
    string,
    SessionLookup,
    AuthLookupFailed,
    ConnectionRevalidator
  >;

  constructor() {
    this.cache = Effect.runSync(
      Cache.makeWith(
        (_connectionId: string) =>
          Effect.gen(function* () {
            const revalidate = yield* ConnectionRevalidator;

            return yield* Effect.tryPromise({
              try: () => revalidate(),
              catch: (cause) => new AuthLookupFailed({ cause }),
            });
          }),
        {
          capacity: AUTH_CACHE_CAPACITY,
          // Only successful lookups are kept; a failure expires immediately
          // so the next intent re-checks.
          timeToLive: (exit) => (Exit.isSuccess(exit) ? AUTH_REVALIDATE_TTL_MS : 0),
          requireServicesAt: "lookup",
        },
      ),
    );
  }

  // `lost` when the session was revoked/expired or now belongs to another
  // user. Fail-open: a transient auth-DB hiccup shouldn't demote every active
  // chatter, so a failed lookup is logged and reported as `valid`.
  check(
    connectionId: string,
    expectedUserId: string,
    revalidate: AuthRevalidator,
  ): Effect.Effect<SessionCheck> {
    return Cache.get(this.cache, connectionId).pipe(
      Effect.map((session): SessionCheck =>
        session === null || session.userId !== expectedUserId ? "lost" : "valid",
      ),
      Effect.catchTag("AuthLookupFailed", (e) =>
        Effect.sync((): SessionCheck => {
          console.error("revalidateAuth failed; treating session as still valid", e.cause);

          return "valid";
        }),
      ),
      Effect.provideService(ConnectionRevalidator, revalidate),
    );
  }

  forget(connectionId: string): Effect.Effect<void> {
    return Cache.invalidate(this.cache, connectionId);
  }
}
