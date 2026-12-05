import { type } from "arktype";

import { emptyLifetime } from "./lifetime";
import type { LifetimeBlob } from "./lifetime";
import { sessionSchema } from "./session-codec";
import type { SerializedSession } from "./session-codec";

export type LegacyStorage = {
  lifetime: LifetimeBlob;
  session: SerializedSession | null;
};

const LIFETIME_FIELDS: ReadonlyArray<keyof LifetimeBlob> = [
  "gamesPlayed",
  "kings",
  "queens",
  "thirds",
  "jokers",
  "longestKingStreak",
  "longestJokerStreak",
  "currentKingStreak",
  "currentJokerStreak",
];

// `royalty:v1`, the blob written before the collections.
const legacyBlob = type("string.json.parse").to({
  schemaVersion: "1",
  "currentSession?": "unknown",
  "lifetime?": "unknown",
});

const lifetimeFields = type({ "[string]": "unknown" });

const count = type("number.integer >= 0");

// Text that isn't JSON, or any schemaVersion but 1, is null: the old reader
// started over on those too. A Session that fails the Session schema (one from
// before bots had Strategies, say) is dropped. Lifetime fields are kept one by
// one (a missing or broken one counts as 0), so one bad field never costs the rest.
export function legacyStorage(raw: string): LegacyStorage | null {
  const blob = legacyBlob(raw);

  if (blob instanceof type.errors) {
    return null;
  }

  const stored = lifetimeFields(blob.lifetime);
  const lifetime = emptyLifetime();

  for (const name of LIFETIME_FIELDS) {
    const value = stored instanceof type.errors ? 0 : count(stored[name]);

    if (!(value instanceof type.errors)) {
      lifetime[name] = value;
    }
  }

  const session = sessionSchema(blob.currentSession);

  return { lifetime, session: session instanceof type.errors ? null : session };
}
