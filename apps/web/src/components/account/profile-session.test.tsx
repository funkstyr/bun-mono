import { ORPCError } from "@orpc/client";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { authClient } from "@/lib/auth-client";

import { ProfileSection } from "./profile-section";

// better-auth's client captures `fetch` when it is created, so the fake
// network has to be installed before `auth-client` is imported.
const network = vi.hoisted(() => {
  const state = {
    handle: (url: URL): Response => new Response(`No fake for ${url.pathname}`, { status: 503 }),
  };

  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    return state.handle(new URL(new Request(input, init).url));
  });

  return state;
});

afterEach(cleanup);

type ProfileUser = { name: string; username: string };

const ada: ProfileUser = { name: "Ada Lovelace", username: "ada" };
const alan: ProfileUser = { name: "Alan Turing", username: "alan" };

type FakeServer = { name: string; sessionQueries: Array<URLSearchParams> };

// Stands in for apps/server: better-auth's /get-session reads the stored
// name, and the oRPC updateProfile call either renames or is refused.
function serveSession(
  server: FakeServer,
  update: { renameTo: string } | { refuseWith: ORPCError<string, unknown> },
): void {
  network.handle = (url) => {
    if (url.pathname.endsWith("/get-session")) {
      server.sessionQueries.push(url.searchParams);

      return Response.json({
        session: { id: "s1", userId: "u1", token: "t", expiresAt: "2999-01-01T00:00:00.000Z" },
        user: { id: "u1", name: server.name, email: "ada@example.test" },
      });
    }

    if ("refuseWith" in update) {
      return Response.json(
        { json: update.refuseWith.toJSON(), meta: [] },
        { status: update.refuseWith.status },
      );
    }

    server.name = update.renameTo;

    return Response.json({ json: { ok: true }, meta: [] });
  };
}

function HeaderName() {
  const { data } = authClient.useSession();

  return <output aria-label="Signed in as">{data?.user.name ?? ""}</output>;
}

// The session store is a module singleton: signal it so each test's reader
// fetches its own fake server's session instead of the last test's.
async function renderAccount(server: FakeServer, user: ProfileUser): Promise<void> {
  authClient.$store.notify("$sessionSignal");

  render(
    <>
      <HeaderName />

      <ProfileSection user={user} />
    </>,
  );

  expect((await screen.findByText(server.name)).getAttribute("aria-label")).toBe("Signed in as");
}

function saveProfile(fields: { name?: string; username?: string }): void {
  if (fields.name !== undefined) {
    fireEvent.input(screen.getByLabelText("Name"), { target: { value: fields.name } });
  }

  if (fields.username !== undefined) {
    fireEvent.input(screen.getByLabelText("Username"), { target: { value: fields.username } });
  }

  const form = screen.getByRole("button", { name: "Save profile" }).closest("form");

  if (form === null) {
    throw new Error("Save profile isn't in a form");
  }

  fireEvent.submit(form);
}

test("a saved display name reaches every useSession reader, bypassing the cookie cache", async () => {
  const server: FakeServer = { name: ada.name, sessionQueries: [] };

  serveSession(server, { renameTo: "Grace Hopper" });
  await renderAccount(server, ada);

  saveProfile({ name: "Grace Hopper" });

  await vi.waitFor(() =>
    expect(screen.getByLabelText("Signed in as").textContent).toBe("Grace Hopper"),
  );
  expect(server.sessionQueries.at(-1)?.get("disableCookieCache")).toBe("true");
});

test("a saved profile keeps its values, and Save stays off, after the session refetch", async () => {
  const server: FakeServer = { name: ada.name, sessionQueries: [] };

  serveSession(server, { renameTo: "Grace Hopper" });
  await renderAccount(server, ada);

  saveProfile({ name: "Grace Hopper", username: "grace" });

  await vi.waitFor(() =>
    expect(screen.getByLabelText("Signed in as").textContent).toBe("Grace Hopper"),
  );
  expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("Grace Hopper");
  expect(screen.getByLabelText<HTMLInputElement>("Username").value).toBe("grace");
  expect(screen.getByRole("button", { name: "Save profile" }).getAttribute("aria-disabled")).toBe(
    "true",
  );
});

test("a refused profile update leaves the session's display name unchanged", async () => {
  const server: FakeServer = { name: alan.name, sessionQueries: [] };

  serveSession(server, {
    refuseWith: new ORPCError("CONFLICT", {
      message: "Username taken",
      data: { field: "username", reason: "taken" },
    }),
  });
  await renderAccount(server, alan);

  const queriesBefore = server.sessionQueries.length;

  saveProfile({ name: "Alan Renamed", username: "grace" });

  expect(await screen.findByText("That username is already taken")).toBeTruthy();
  expect(screen.getByLabelText("Signed in as").textContent).toBe("Alan Turing");
  expect(server.sessionQueries.length).toBe(queriesBefore);
});
