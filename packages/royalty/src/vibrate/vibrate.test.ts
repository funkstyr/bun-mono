import { afterEach, describe, expect, it, vi } from "vitest";

import { buzz, deviceVibrate, VIBRATION_PATTERNS } from "./vibrate";
import type { Vibrate } from "./vibrate";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("buzz", () => {
  it("vibrates the cue's pattern", () => {
    const vibrate = vi.fn<Vibrate>(() => true);

    buzz("your-turn", vibrate);
    buzz("game-end", vibrate);

    expect(vibrate.mock.calls).toEqual([
      [VIBRATION_PATTERNS["your-turn"]],
      [VIBRATION_PATTERNS["game-end"]],
    ]);
  });

  it("does nothing without a vibrate function", () => {
    expect(() => buzz("your-turn", null)).not.toThrow();
  });

  it("swallows a vibrate call that throws", () => {
    const vibrate = vi.fn<Vibrate>(() => {
      throw new Error("blocked");
    });

    expect(() => buzz("game-end", vibrate)).not.toThrow();
  });
});

describe("deviceVibrate", () => {
  it("is null where the browser has no vibrate (iOS, desktop Safari)", () => {
    vi.stubGlobal("navigator", {});

    expect(deviceVibrate()).toBeNull();
  });

  it("calls the browser's vibrate on the navigator", () => {
    const nav = { vibrate: vi.fn<Vibrate>(() => true) };

    vi.stubGlobal("navigator", nav);

    deviceVibrate()?.(40);

    expect(nav.vibrate).toHaveBeenCalledWith(40);
  });

  it("waits for the page's first tap, which the browser requires", () => {
    const nav = {
      vibrate: vi.fn<Vibrate>(() => true),
      userActivation: { hasBeenActive: false },
    };

    vi.stubGlobal("navigator", nav);

    deviceVibrate()?.(40);

    expect(nav.vibrate).not.toHaveBeenCalled();

    nav.userActivation.hasBeenActive = true;
    deviceVibrate()?.(40);

    expect(nav.vibrate).toHaveBeenCalledOnce();
  });
});
