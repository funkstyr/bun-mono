import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { createAgent } from "@projects/core-ui/ui-agent";

import { RoyaltyHeader } from "./royalty-header";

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

// Rules is the first of the Game actions: a sheet of buttons on a phone, a menu wider. On the
// phone it opens once the actions sheet has closed.
async function openRules(role: "button" | "menuitem") {
  fireEvent.click(screen.getByRole("button", { name: "Game actions" }));

  await act(async () => {
    fireEvent.click(screen.getByRole(role, { name: "Rules" }));
  });

  await screen.findByRole("dialog", { name: "How to play Royalty" });
}

function rulesKind(): string | undefined {
  return createAgent()
    .snapshot()
    .find((entry) => entry.label === "How to play Royalty")?.component;
}

test("on a phone the Rules open as a bottom sheet, with the same names as the dialog", async () => {
  viewport(375);
  render(<RoyaltyHeader title="Royalty" />);

  await openRules("button");

  expect(screen.getByRole("dialog", { name: "How to play Royalty" })).toBeTruthy();
  expect(rulesKind()).toBe("drawer");

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
  });

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Game actions" }));
});

test("at 640px and wider the Rules stay a centred dialog", async () => {
  viewport(640);
  render(<RoyaltyHeader title="Royalty" />);

  await openRules("menuitem");

  expect(screen.getByRole("dialog", { name: "How to play Royalty" })).toBeTruthy();
  expect(rulesKind()).toBe("dialog");
});

test("closing the dialog hands focus back to the Game actions button", async () => {
  viewport(1024);
  render(<RoyaltyHeader title="Royalty" />);

  await openRules("menuitem");

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
  });

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Game actions" }));
});
