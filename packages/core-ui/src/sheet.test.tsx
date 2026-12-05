import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./sheet";
import type { SheetHeight } from "./sheet";
import { createAgent } from "./ui-agent";

afterEach(cleanup);

const LOG_HEIGHTS: ReadonlyArray<SheetHeight> = ["half", "full"];

type RulesSheetProps = {
  heights?: ReadonlyArray<SheetHeight>;
  modal?: boolean;
  onOpenChange?: (open: boolean) => void;
};

function renderRulesSheet({ heights, modal, onOpenChange }: RulesSheetProps = {}) {
  render(
    <>
      <button type="button">Play cards</button>

      <Sheet heights={heights} modal={modal} onOpenChange={onOpenChange}>
        <SheetTrigger>Rules</SheetTrigger>

        <SheetContent>
          <SheetHeader>
            <SheetTitle>How to play</SheetTitle>

            <SheetDescription>Be the first out.</SheetDescription>
          </SheetHeader>

          <SheetBody>
            <p>Beat the top Hand or pass.</p>
          </SheetBody>

          <SheetClose>Got it</SheetClose>
        </SheetContent>
      </Sheet>
    </>,
  );
}

// `inert` on the element or an ancestor (jsdom keeps the property without reflecting it).
function isInert(el: HTMLElement): boolean {
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    if (node.inert) {
      return true;
    }
  }

  return false;
}

function open(): HTMLElement {
  fireEvent.click(screen.getByRole("button", { name: "Rules" }));

  return screen.getByRole("dialog", { name: "How to play" });
}

test("a trigger opens a modal sheet named by its title and described by its description", async () => {
  renderRulesSheet();

  const sheet = open();

  expect(sheet.getAttribute("aria-modal")).toBe("true");
  expect(sheet.getAttribute("aria-describedby")).toBe(screen.getByText("Be the first out.").id);

  await waitFor(() => {
    expect(sheet.contains(document.activeElement)).toBe(true);
  });
});

test("its Close button closes it and returns focus to the trigger", () => {
  const onOpenChange = vi.fn<(open: boolean) => void>();

  renderRulesSheet({ onOpenChange });
  open();

  fireEvent.click(screen.getByRole("button", { name: "Close" }));

  expect(onOpenChange).toHaveBeenLastCalledWith(false, expect.anything());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Rules" }));
});

test("Escape closes it", () => {
  renderRulesSheet();

  const sheet = open();

  fireEvent.keyDown(sheet, { key: "Escape" });

  expect(screen.queryByRole("dialog")).toBeNull();
});

test("SheetClose closes it too", () => {
  renderRulesSheet();
  open();

  fireEvent.click(screen.getByRole("button", { name: "Got it" }));

  expect(screen.queryByRole("dialog")).toBeNull();
});

test("a modal sheet keeps focus inside: the page behind it is inert until it closes", async () => {
  renderRulesSheet();
  open();

  const play = screen.getByRole("button", { name: "Play cards" });

  // Inert: neither Tab, a press nor a screen reader reaches the page while the sheet is open.
  await waitFor(() => {
    expect(isInert(play)).toBe(true);
  });

  fireEvent.click(screen.getByRole("button", { name: "Close" }));

  expect(isInert(play)).toBe(false);
});

test("a non-modal sheet leaves the page usable and stays open while it's used", async () => {
  const onPlay = vi.fn<() => void>();

  render(
    <>
      <button onClick={onPlay} type="button">
        Play cards
      </button>

      <Sheet heights={LOG_HEIGHTS} modal={false}>
        <SheetTrigger>Log</SheetTrigger>

        <SheetContent>
          <SheetTitle>Play log</SheetTitle>
        </SheetContent>
      </Sheet>
    </>,
  );

  fireEvent.click(screen.getByRole("button", { name: "Log" }));

  const sheet = screen.getByRole("dialog", { name: "Play log" });

  expect(sheet.getAttribute("aria-modal")).toBeNull();

  const play = screen.getByRole("button", { name: "Play cards" });

  // A modal sheet makes the page inert one frame after it opens; wait past that.
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
  });

  expect(isInert(play)).toBe(false);

  fireEvent.pointerDown(play);
  fireEvent.click(play);

  expect(onPlay).toHaveBeenCalledOnce();
  expect(screen.getByRole("dialog", { name: "Play log" })).toBeTruthy();
});

test("a non-modal sheet can close on a press outside it", async () => {
  render(
    <>
      <p>The Table</p>

      <Sheet heights={LOG_HEIGHTS} modal={false} closeOnOutsidePress>
        <SheetTrigger>Log</SheetTrigger>

        <SheetContent>
          <SheetTitle>Play log</SheetTitle>
        </SheetContent>
      </Sheet>
    </>,
  );

  fireEvent.click(screen.getByRole("button", { name: "Log" }));

  expect(screen.getByRole("dialog", { name: "Play log" })).toBeTruthy();

  // The outside-press listener is armed a frame after the sheet opens.
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
  });

  const table = screen.getByText("The Table");

  fireEvent.pointerDown(table);
  fireEvent.mouseDown(table);
  fireEvent.pointerUp(table);
  fireEvent.click(table);

  await waitFor(() => {
    expect(screen.queryByRole("dialog", { name: "Play log" })).toBeNull();
  });
});

test("a sheet with half and full heights has a Resize handle; one with a single height has none", () => {
  renderRulesSheet({ heights: LOG_HEIGHTS });
  open();

  expect(screen.getByRole("button", { name: "Resize" })).toBeTruthy();

  cleanup();
  renderRulesSheet();
  open();

  expect(screen.queryByRole("button", { name: "Resize" })).toBeNull();
});

test("an agent opens the sheet from its trigger and reads it", async () => {
  const agent = createAgent();

  renderRulesSheet();

  const result = await act(() => agent.act({ steps: [{ ref: "Rules", action: "press" }] }));

  expect(result.error?.message).toBeUndefined();

  const sheet = agent.snapshot().find((entry) => entry.label === "How to play");

  expect(sheet?.open).toBe(true);
});
