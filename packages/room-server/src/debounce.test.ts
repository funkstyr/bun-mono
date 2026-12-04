import { describe, expect, it } from "vitest";

import { createDebounceState, debouncedEventGoesOut } from "./debounce";

describe("debouncedEventGoesOut", () => {
  it("lets one event per sender out per window and drops the rest", () => {
    const state = createDebounceState();

    const sent = [0, 500, 1499, 1500, 1600].map((now) =>
      debouncedEventGoesOut(state, "u1", 1500, now),
    );

    expect(sent).toEqual([true, false, false, true, false]);
  });

  it("keeps each sender's window apart", () => {
    const state = createDebounceState();

    debouncedEventGoesOut(state, "u1", 1500, 0);

    expect(debouncedEventGoesOut(state, "u2", 1500, 10)).toBe(true);
  });
});
