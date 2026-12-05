import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { toast } from "./toast";
import { Toaster } from "./toaster";

type MediaList = EventTarget & { matches: boolean; media: string };

afterEach(() => {
  act(() => {
    toast.dismiss();
  });
  vi.unstubAllGlobals();
  cleanup();
});

// A screen `width` px wide.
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

// The toast stack; its `data-side` is the edge it sits on.
const REGION = '[data-slot="toast-region"]';

test("on a phone toasts drop from the top, clear of a game's hand at the bottom", () => {
  viewport(375);
  render(<Toaster />);

  act(() => {
    toast("Ready to use offline.");
  });

  expect(screen.getByText("Ready to use offline.")).toBeTruthy();
  expect(document.querySelector<HTMLElement>(REGION)?.dataset["side"]).toBe("top");
});

test("on a wider screen they stack at the bottom right", () => {
  viewport(1024);
  render(<Toaster />);

  act(() => {
    toast("Saved.");
  });

  expect(screen.getByText("Saved.")).toBeTruthy();
  expect(document.querySelector<HTMLElement>(REGION)?.dataset["side"]).toBe("bottom");
});
