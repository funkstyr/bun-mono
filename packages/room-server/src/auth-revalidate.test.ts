import { it } from "@effect/vitest";
import { Effect } from "effect";
import { TestClock } from "effect/testing";
import { describe, expect, vi } from "vitest";

import { SessionRevalidator } from "./auth-revalidate";
import type { AuthRevalidator } from "./types";

function sessionFor(userId: string | null) {
  return vi.fn<AuthRevalidator>(async () => (userId === null ? null : { userId }));
}

describe("SessionRevalidator", () => {
  it.effect("looks the session up once per 60s per connection", () =>
    Effect.gen(function* () {
      const sessions = new SessionRevalidator();
      const revalidate = sessionFor("alice");
      const check = sessions.check("c-1", "alice", revalidate);

      yield* check;
      yield* check;

      expect(revalidate).toHaveBeenCalledTimes(1);

      yield* TestClock.adjust(59_999);
      yield* check;

      expect(revalidate).toHaveBeenCalledTimes(1);

      yield* TestClock.adjust(1);
      yield* check;

      expect(revalidate).toHaveBeenCalledTimes(2);
    }),
  );

  it.effect("reports lost when the session lookup returns null", () =>
    Effect.gen(function* () {
      const sessions = new SessionRevalidator();

      expect(yield* sessions.check("c-1", "alice", sessionFor(null))).toBe("lost");
    }),
  );

  it.effect("reports lost when the session now belongs to a different user", () =>
    Effect.gen(function* () {
      const sessions = new SessionRevalidator();

      expect(yield* sessions.check("c-1", "alice", sessionFor("mallory"))).toBe("lost");
    }),
  );

  it.effect("treats a failed lookup as valid and does not cache it", () =>
    Effect.gen(function* () {
      const sessions = new SessionRevalidator();

      const revalidate = vi
        .fn<AuthRevalidator>()
        .mockRejectedValueOnce(new Error("db down"))
        .mockResolvedValueOnce({ userId: "alice" });

      const errSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

      expect(yield* sessions.check("c-1", "alice", revalidate)).toBe("valid");
      expect(yield* sessions.check("c-1", "alice", revalidate)).toBe("valid");
      expect(revalidate).toHaveBeenCalledTimes(2);
      expect(errSpy).toHaveBeenCalledOnce();
      expect(errSpy.mock.calls[0]?.[1]).toEqual(new Error("db down"));

      errSpy.mockRestore();
    }),
  );

  it.effect("shares one lookup between concurrent checks of the same connection", () =>
    Effect.gen(function* () {
      const sessions = new SessionRevalidator();
      const revalidate = sessionFor("alice");
      const check = sessions.check("c-1", "alice", revalidate);

      yield* Effect.all([check, check], { concurrency: "unbounded" });

      expect(revalidate).toHaveBeenCalledTimes(1);
    }),
  );

  it.effect("forget forces a fresh lookup", () =>
    Effect.gen(function* () {
      const sessions = new SessionRevalidator();
      const revalidate = sessionFor("alice");

      yield* sessions.check("c-1", "alice", revalidate);
      yield* sessions.forget("c-1");
      yield* sessions.check("c-1", "alice", revalidate);

      expect(revalidate).toHaveBeenCalledTimes(2);
    }),
  );
});
