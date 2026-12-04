import { vi } from "vitest";

// A seeded stand-in for Math.random (mulberry32). Tests that deal through
// newPlaySession / newWatchSession get the same hands and Seat on every run,
// so the paths they take, and the coverage they record, don't change between
// runs.
function seededRandom(seed: number): () => number {
  let state = seed;

  return () => {
    state = (state + 0x6d_2b_79_f5) | 0;

    let t = Math.imul(state ^ (state >>> 15), 1 | state);

    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

// Call from beforeEach; undo with vi.restoreAllMocks() in afterEach.
export function seedMathRandom(seed: number): void {
  vi.spyOn(Math, "random").mockImplementation(seededRandom(seed));
}
