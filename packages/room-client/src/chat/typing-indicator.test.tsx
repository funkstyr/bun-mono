import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { TypingIndicator } from "./typing-indicator";

afterEach(cleanup);

const names: Readonly<Record<string, string>> = Object.fromEntries(
  ["Alice", "Bob", "Carol", "Dave"].map((name) => [name.toLowerCase(), name]),
);

function typing(ids: ReadonlyArray<string>, myUserId: string | null = "me"): void {
  render(<TypingIndicator typingUserIds={ids} displayNamesByUserId={names} myUserId={myUserId} />);
}

it("shows nothing when only I am typing", () => {
  typing(["alice"], "alice");

  expect(screen.queryByText(/typing/)).toBeNull();
});

it("names two typers", () => {
  typing(["alice", "bob"]);

  expect(screen.getByText("Alice and Bob are typing…")).toBeTruthy();
});

it("names three typers with an Oxford comma", () => {
  typing(["alice", "bob", "carol"]);

  expect(screen.getByText("Alice, Bob, and Carol are typing…")).toBeTruthy();
});

it("stays vague from four typers, and never shows a stranger's id", () => {
  typing(["alice", "bob", "carol", "dave"]);

  expect(screen.getByText("Several people are typing…")).toBeTruthy();

  cleanup();
  typing(["stranger-id-123"]);

  expect(screen.getByText("Someone is typing…")).toBeTruthy();
});
