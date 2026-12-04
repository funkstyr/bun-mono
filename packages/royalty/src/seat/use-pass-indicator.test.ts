import { act } from "react";
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PassEvent } from "../use-game-helpers";
import { usePassIndicator } from "./use-pass-indicator";

describe("usePassIndicator", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows nothing without a pass", () => {
    const { result } = renderHook(() => usePassIndicator(null));

    expect(result.current).toBeNull();
  });

  it("shows the passing Seat, then clears it after a moment", () => {
    // One event object across renders, as the hook's state hands it over.
    const pass: PassEvent = { seat: 2, key: 1 };
    const { result } = renderHook(() => usePassIndicator(pass));

    expect(result.current).toBe(2);

    act(() => {
      vi.advanceTimersByTime(900);
    });

    expect(result.current).toBeNull();
  });

  it("shows a new pass even after the last one cleared", () => {
    const { result, rerender } = renderHook(
      ({ event }: { event: PassEvent }) => usePassIndicator(event),
      { initialProps: { event: { seat: 1, key: 1 } } },
    );

    act(() => {
      vi.advanceTimersByTime(900);
    });
    rerender({ event: { seat: 3, key: 2 } });

    expect(result.current).toBe(3);
  });
});
