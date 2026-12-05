import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { memoryStorage } from "@projects/local-store/browser-storage";

import { createPrefsStore, PREFS_STORAGE_KEY, readVibrate, useVibratePref } from "./vibrate-pref";

describe("the Vibrate setting", () => {
  it("is off on a device that never set it", () => {
    expect(readVibrate(createPrefsStore(memoryStorage()))).toBe(false);
  });

  it("stays set after a reload", () => {
    const { result } = renderHook(() => useVibratePref());

    expect(result.current.vibrate).toBe(false);

    act(() => result.current.setVibrate(true));

    expect(result.current.vibrate).toBe(true);

    // A reload: a fresh store over the same localStorage.
    expect(readVibrate(createPrefsStore(window.localStorage))).toBe(true);
  });

  it("reads a stored row it doesn't understand as off", () => {
    const storage = memoryStorage();

    storage.setItem(
      PREFS_STORAGE_KEY,
      JSON.stringify({ "s:device": { versionKey: "v", data: { id: "device", vibrate: "yes" } } }),
    );

    expect(readVibrate(createPrefsStore(storage))).toBe(false);
  });

  it("keeps fields a later version adds", () => {
    const storage = memoryStorage();

    storage.setItem(
      PREFS_STORAGE_KEY,
      JSON.stringify({
        "s:device": { versionKey: "v", data: { id: "device", vibrate: true, sound: false } },
      }),
    );

    expect(readVibrate(createPrefsStore(storage))).toBe(true);
  });
});
