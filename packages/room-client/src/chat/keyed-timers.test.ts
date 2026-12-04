import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createKeyedTimers } from "./keyed-timers";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

it("restarting a key's timer cancels the pending one", () => {
  const timers = createKeyedTimers();
  const expired = vi.fn<() => void>();

  timers.restart("bob", 1000, expired);
  vi.advanceTimersByTime(800);
  timers.restart("bob", 1000, expired);
  vi.advanceTimersByTime(800);

  expect(expired).not.toHaveBeenCalled();

  vi.advanceTimersByTime(200);

  expect(expired).toHaveBeenCalledOnce();
});

it("clearAll cancels every pending timer", () => {
  const timers = createKeyedTimers();
  const expired = vi.fn<() => void>();

  timers.restart("bob", 1000, expired);
  timers.restart("carol", 1000, expired);
  timers.clearAll();
  vi.advanceTimersByTime(2000);

  expect(expired).not.toHaveBeenCalled();
});
