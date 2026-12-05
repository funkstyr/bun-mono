import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { createAgent } from "@projects/core-ui/ui-agent";

import { RulesModal } from "./rules-modal";

type MediaList = EventTarget & { matches: boolean; media: string };

afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
});

// A viewport `width` px wide: answers the max-width queries the way a browser would.
function viewport(width: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn<(media: string) => MediaList>((media) => {
      const max = /max-width:\s*([\d.]+)px/.exec(media)?.[1];

      return Object.assign(new EventTarget(), {
        matches: max !== undefined && width <= Number(max),
        media,
      });
    }),
  );
}

function rulesKind(): string | undefined {
  return createAgent()
    .snapshot()
    .find((entry) => entry.label === "How to play Royalty")?.component;
}

test("on a phone the Rules open as a bottom sheet, with the same names as the dialog", async () => {
  viewport(375);
  render(<RulesModal />);

  fireEvent.click(screen.getByRole("button", { name: "Rules" }));

  expect(screen.getByRole("dialog", { name: "How to play Royalty" })).toBeTruthy();
  expect(rulesKind()).toBe("drawer");

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
  });

  expect(screen.queryByRole("dialog")).toBeNull();
});

test("at 640px and wider the Rules stay a centred dialog", () => {
  viewport(640);
  render(<RulesModal />);

  fireEvent.click(screen.getByRole("button", { name: "Rules" }));

  expect(screen.getByRole("dialog", { name: "How to play Royalty" })).toBeTruthy();
  expect(rulesKind()).toBe("dialog");
});
