import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useWakeLock } from "./use-wake-lock";

class FakeSentinel extends EventTarget implements WakeLockSentinel {
  onrelease: WakeLockSentinel["onrelease"] = null;
  released = false;
  readonly type = "screen";

  release = vi.fn<WakeLockSentinel["release"]>(async () => {
    this.released = true;
  });
}

type FakeWakeLock = { request: ReturnType<typeof vi.fn<WakeLock["request"]>> };

function stubWakeLock(request: WakeLock["request"]): FakeWakeLock {
  const wakeLock: FakeWakeLock = { request: vi.fn<WakeLock["request"]>(request) };

  vi.stubGlobal("navigator", { wakeLock });

  return wakeLock;
}

function grantingWakeLock() {
  const sentinels: Array<FakeSentinel> = [];

  const wakeLock = stubWakeLock(async () => {
    const sentinel = new FakeSentinel();
    sentinels.push(sentinel);

    return sentinel;
  });

  return { wakeLock, sentinels };
}

// Lets the awaited request() settle.
async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

function setVisibility(state: DocumentVisibilityState) {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("useWakeLock", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("requests a screen wake lock while running", async () => {
    const { wakeLock } = grantingWakeLock();

    renderHook(() => useWakeLock(true));
    await flush();

    expect(wakeLock.request).toHaveBeenCalledExactlyOnceWith("screen");
  });

  it("releases the lock when the timer stops", async () => {
    const { sentinels } = grantingWakeLock();

    const { rerender } = renderHook(({ active }) => useWakeLock(active), {
      initialProps: { active: true },
    });

    await flush();
    rerender({ active: false });

    expect(sentinels[0]?.release).toHaveBeenCalledOnce();
  });

  it("releases the lock on unmount", async () => {
    const { sentinels } = grantingWakeLock();

    const { unmount } = renderHook(() => useWakeLock(true));
    await flush();
    unmount();

    expect(sentinels[0]?.release).toHaveBeenCalledOnce();
  });

  it("doesn't request a lock while not running", async () => {
    const { wakeLock } = grantingWakeLock();

    renderHook(() => useWakeLock(false));
    await flush();

    expect(wakeLock.request).not.toHaveBeenCalled();
  });

  it("releases a lock granted only after the timer already stopped", async () => {
    const { sentinels } = grantingWakeLock();

    const { unmount } = renderHook(() => useWakeLock(true));
    unmount();
    await flush();

    expect(sentinels[0]?.release).toHaveBeenCalledOnce();
  });

  it("re-requests the lock when the page becomes visible after the browser released it", async () => {
    const { wakeLock, sentinels } = grantingWakeLock();

    renderHook(() => useWakeLock(true));
    await flush();

    const first = sentinels[0];

    if (first) {
      first.released = true;
    }

    act(() => {
      setVisibility("visible");
    });

    await flush();

    expect(wakeLock.request).toHaveBeenCalledTimes(2);
  });

  it("keeps a lock it still holds when the page becomes visible", async () => {
    const { wakeLock } = grantingWakeLock();

    renderHook(() => useWakeLock(true));
    await flush();

    act(() => {
      setVisibility("visible");
    });

    await flush();

    expect(wakeLock.request).toHaveBeenCalledOnce();
  });

  it("ignores a refused request", async () => {
    const wakeLock = stubWakeLock(async () => {
      throw new DOMException("not allowed", "NotAllowedError");
    });

    const { unmount } = renderHook(() => useWakeLock(true));
    await flush();

    expect(wakeLock.request).toHaveBeenCalledOnce();
    expect(unmount).not.toThrow();
  });

  it("is skipped when the browser has no wake lock API", async () => {
    vi.stubGlobal("navigator", {});

    const { unmount } = renderHook(() => useWakeLock(true));
    await flush();

    expect(() => {
      setVisibility("visible");
      unmount();
    }).not.toThrow();
  });
});
