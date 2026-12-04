import { ORPCError } from "@orpc/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { PasswordSection } from "./password-section";
import { ProfileSection } from "./profile-section";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const user = { name: "Ada Lovelace", username: "ada", displayUsername: "Ada" };

// The server answers every call with this error, encoded as oRPC's RPC
// protocol does, so the real client decodes it into an ORPCError.
function serverRejects(error: ORPCError<string, unknown>): void {
  const body = JSON.stringify({ json: error.toJSON(), meta: [] });

  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(body, {
          status: error.status,
          headers: { "content-type": "application/json" },
        }),
    ),
  );
}

function renderWithQueries(section: React.ReactNode): void {
  render(<QueryClientProvider client={new QueryClient()}>{section}</QueryClientProvider>);
}

function submit(buttonName: string): void {
  const form = screen.getByRole("button", { name: buttonName }).closest("form");

  if (form === null) {
    throw new Error(`${buttonName} isn't in a form`);
  }

  fireEvent.submit(form);
}

function type(label: string, value: string): void {
  fireEvent.input(screen.getByLabelText(label), { target: { value } });
}

test("a taken username shows under the Username field", async () => {
  serverRejects(
    new ORPCError("CONFLICT", {
      message: "Username taken",
      data: { field: "username", reason: "taken" },
    }),
  );
  renderWithQueries(<ProfileSection user={user} />);

  type("Username", "grace");
  submit("Save profile");

  expect(await screen.findByText("That username is already taken")).toBeTruthy();
});

test("a username the server refuses shows that reason's message", async () => {
  serverRejects(
    new ORPCError("BAD_REQUEST", {
      message: "Invalid username",
      data: { field: "username", reason: "reserved" },
    }),
  );
  renderWithQueries(<ProfileSection user={user} />);

  type("Username", "grace");
  submit("Save profile");

  expect(await screen.findByText("That username is reserved")).toBeTruthy();
});

test("a wrong current password shows under the Current password field", async () => {
  serverRejects(
    new ORPCError("BAD_REQUEST", {
      message: "Invalid password",
      data: { field: "currentPassword", reason: "invalid" },
    }),
  );
  renderWithQueries(<PasswordSection />);

  type("Current password", "not-my-password");
  type("New password", "a-new-password");
  type("Confirm password", "a-new-password");
  submit("Update password");

  expect(await screen.findByText("Current password is incorrect")).toBeTruthy();
});
