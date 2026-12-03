import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useDelayedAction } from "./use-delayed-action";

describe("useDelayedAction", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs the action once its delay has passed", () => {
    const action = vi.fn<() => void>();
    renderHook(() => useDelayedAction(300, action));

    vi.advanceTimersByTime(299);
    expect(action).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(action).toHaveBeenCalledOnce();
  });

  it("does nothing while the delay is null", () => {
    const action = vi.fn<() => void>();
    renderHook(() => useDelayedAction(null, action));

    vi.runAllTimers();
    expect(action).not.toHaveBeenCalled();
  });

  it("drops the pending action on unmount", () => {
    const action = vi.fn<() => void>();
    const { unmount } = renderHook(() => useDelayedAction(300, action));

    unmount();
    vi.runAllTimers();
    expect(action).not.toHaveBeenCalled();
  });

  it("re-arms with the full delay when the action changes", () => {
    const first = vi.fn<() => void>();
    const second = vi.fn<() => void>();

    const { rerender } = renderHook(({ action }) => useDelayedAction(300, action), {
      initialProps: { action: first },
    });

    vi.advanceTimersByTime(200);
    rerender({ action: second });
    vi.advanceTimersByTime(200);
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });
});
