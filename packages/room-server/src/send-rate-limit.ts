import type { ActorIntent, RateLimit } from "@projects/room-protocol/room-kind";

// Rolling-window send timestamps per budget and Member, pruned in place on
// each check. Pure and I/O-free: the Bun actor and the rooms-worker's
// Durable Object each keep one per Room.
export type SendRateLimitState = Map<string, Array<number>>;

export function createSendRateLimitState(): SendRateLimitState {
  return new Map();
}

// Records `intentKind` against the budget that names it and returns null
// while `userId` is within it; past it, returns the budget's reason and
// records nothing, so a refused attempt doesn't hold the budget shut. An
// intent no budget names is never limited.
export function rateLimitRejection(
  rateLimits: ReadonlyArray<RateLimit>,
  state: SendRateLimitState,
  intentKind: ActorIntent["kind"],
  userId: string,
  now: number,
): string | null {
  const limit = rateLimits.find((l) => l.intentKinds.includes(intentKind));

  if (limit === undefined) {
    return null;
  }

  const key = `${limit.reason}\u0000${userId}`;
  const cutoff = now - limit.windowMs;
  const fresh = (state.get(key) ?? []).filter((t) => t > cutoff);

  if (fresh.length >= limit.count) {
    state.set(key, fresh);

    return limit.reason;
  }

  fresh.push(now);
  state.set(key, fresh);

  return null;
}
