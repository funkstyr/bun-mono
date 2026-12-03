import type { LibSQLDatabase } from "drizzle-orm/libsql";

import type * as authSchema from "@projects/db/schema/auth";
import type * as roomSchema from "@projects/db/schema/room";
import type { EventEnvelope } from "@projects/room-protocol/envelope";
import type { KindReducer } from "@projects/room-protocol/room-kind";

// What a kind is (reducer, driver, rules) lives in
// `@projects/room-protocol/room-kind`; this file holds the Bun host's own
// shapes.

// The drizzle client shape the room server talks to: the app's real schema
// (auth + room tables). Both `@projects/db`'s singleton and the per-test temp
// databases are built from exactly these schema modules.
export type RoomServerDb = LibSQLDatabase<typeof authSchema & typeof roomSchema>;

// `userId: null` is a cookie-less Spectator. Slot ownership is decided by
// the actor (presence of a `room_member` row), not by this shape. `userId`
// is mutable so the actor can demote a Member whose session is lost mid-
// connection (set it to `null`) without closing the WS — the connection
// keeps reading messages as a Spectator until the User re-authenticates on
// a fresh WS handshake.
export type AuthRevalidator = () => Promise<{ userId: string } | null>;

export type Connection = {
  readonly connectionId: string;
  userId: string | null;
  readonly send: (event: EventEnvelope) => void;
  readonly close: (code: number, reason: string) => void;
  // Re-checks the original handshake cookie against better-auth on every
  // intent (cached ~60s per conn). Returns the live `userId` if the session
  // is still valid, `null` if it was revoked/expired. Omitted in tests that
  // do not exercise the demotion path; the actor treats an undefined
  // revalidator as "auth never expires on this conn".
  readonly revalidateAuth?: AuthRevalidator | undefined;
};

// The hosts are kind-agnostic: they hold whichever kind's reducer the Room's
// kind picks, typed at `unknown` state.
export type ActorReducer = KindReducer<unknown>;
