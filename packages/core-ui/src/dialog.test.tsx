import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog";

afterEach(cleanup);

function renderDialog(showClose: boolean, onOpenChange = vi.fn<(open: boolean) => void>()) {
  render(
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent showClose={showClose}>
        <DialogHeader>
          <DialogTitle>New set</DialogTitle>
        </DialogHeader>
      </DialogContent>
    </Dialog>,
  );

  return onOpenChange;
}

test("an open dialog is named by its title and closes from its Close button", () => {
  const onOpenChange = renderDialog(true);

  expect(screen.getByRole("dialog", { name: "New set" })).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Close" }));

  expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything());
});

test("showClose={false} leaves no Close button", () => {
  renderDialog(false);

  expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
});

test("a trigger opens the dialog; its description names the content and DialogClose dismisses it", () => {
  render(
    <Dialog>
      <DialogTrigger>Create set</DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>New set</DialogTitle>

          <DialogDescription>Rounds of active time and rest.</DialogDescription>
        </DialogHeader>

        <DialogFooter>
          <DialogClose>Cancel</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>,
  );

  fireEvent.click(screen.getByRole("button", { name: "Create set" }));

  const dialog = screen.getByRole("dialog", { name: "New set" });

  expect(dialog.getAttribute("aria-describedby")).toBe(
    screen.getByText("Rounds of active time and rest.").id,
  );

  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

  expect(screen.queryByRole("dialog")).toBeNull();
});
