import { it } from "@effect/vitest";
import { Clock, Effect } from "effect";
import { describe, expect } from "vitest";

import { clockFromNow } from "./actor-clock";

describe("clockFromNow", () => {
  it.effect("Clock.currentTimeMillis reads the injected now", () =>
    Effect.gen(function* () {
      let t = 42;

      const read = Clock.currentTimeMillis.pipe(
        Effect.provideService(
          Clock.Clock,
          clockFromNow(() => t),
        ),
      );

      expect(yield* read).toBe(42);

      t = 1000;

      expect(yield* read).toBe(1000);
    }),
  );
});
