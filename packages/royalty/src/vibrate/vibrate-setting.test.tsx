import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { GameHeader } from "@projects/core-ui/game-header";

import { readVibrate, createPrefsStore } from "./vibrate-pref";
import { VibrateSetting } from "./vibrate-setting";

type MediaList = EventTarget & { matches: boolean; media: string };

afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
});

// A 375px touch phone, whose browser may or may not vibrate.
function phone({ vibrates }: { vibrates: boolean }) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn<(media: string) => MediaList>((media) =>
      Object.assign(new EventTarget(), {
        matches: media.includes("max-width") || media.includes("pointer: coarse"),
        media,
      }),
    ),
  );

  vi.stubGlobal("navigator", vibrates ? { vibrate: () => true } : {});
}

const SETTING = <VibrateSetting />;

function openActions() {
  render(<GameHeader title="Royalty" actions={SETTING} />);

  fireEvent.click(screen.getByRole("button", { name: "Game actions" }));

  return screen.getByRole("dialog", { name: "Game actions" });
}

test("Vibrate is in the Game actions, off by default, and saved when turned on", () => {
  phone({ vibrates: true });

  const toggle = within(openActions()).getByRole("switch", { name: "Vibrate" });

  expect(toggle.getAttribute("aria-checked")).toBe("false");

  fireEvent.click(toggle);

  expect(toggle.getAttribute("aria-checked")).toBe("true");
  expect(readVibrate(createPrefsStore(window.localStorage))).toBe(true);
});

test("a browser that can't vibrate (iOS) gets no dead switch", () => {
  phone({ vibrates: false });

  expect(within(openActions()).queryByRole("switch", { name: "Vibrate" })).toBeNull();
});
