// When each sender's debounced event (chat typing) last went out. Pure and
// I/O-free: the Bun actor and the rooms-worker's Durable Object each keep
// one per Room.
export type DebounceState = Map<string, number>;

export function createDebounceState(): DebounceState {
  return new Map();
}

// Whether `userId`'s debounced event goes out at `now`: at most once per
// `windowMs`. An event that goes out starts a new window; a dropped one
// doesn't.
export function debouncedEventGoesOut(
  state: DebounceState,
  userId: string,
  windowMs: number,
  now: number,
): boolean {
  const last = state.get(userId);

  if (last !== undefined && now - last < windowMs) {
    return false;
  }

  state.set(userId, now);

  return true;
}
