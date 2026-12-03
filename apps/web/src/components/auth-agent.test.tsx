import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeEach, expect, test, vi } from "vitest";

import { createAgent } from "@projects/core-ui/ui-agent";

import SignInForm from "./sign-in-form";
import SignUpForm from "./sign-up-form";

// A stand-in for the better-auth server: no session, and every sign-in or sign-up succeeds.
// Hoisted because the auth client captures `fetch` when its module loads.
const requests = vi.hoisted(() => {
  const log: Array<{ path: string; body: unknown }> = [];

  async function fakeAuthServer(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const request = new Request(input, init);
    const { pathname } = new URL(request.url);
    const text = await request.text();

    log.push({ path: pathname, body: text ? JSON.parse(text) : null });

    return Response.json(pathname.endsWith("/get-session") ? null : { token: "t", user: {} });
  }

  vi.stubGlobal("fetch", fakeAuthServer);

  return log;
});

function authCalls(path: string): Array<unknown> {
  return requests.flatMap((r) => (r.path.endsWith(path) ? [r.body] : []));
}

const agent = createAgent();

beforeEach(() => {
  requests.length = 0;
});

afterEach(cleanup);

// better-auth's session store (nanostores) unmounts 1s after its last
// subscriber leaves, and only then removes its window listeners. Wait that
// out so it happens while jsdom still exists; otherwise it throws from a
// timer after the environment is torn down and fails the run.
const STORE_UNMOUNT_DELAY_MS = 1000;

afterAll(async () => {
  await new Promise((resolve) => {
    setTimeout(resolve, STORE_UNMOUNT_DELAY_MS + 100);
  });
});

function noop() {}

async function renderForm(component: () => React.ReactElement, heading: string) {
  const router = createRouter({
    routeTree: createRootRoute({ component }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });

  render(<RouterProvider router={router} />);

  await screen.findByText(heading);
}

function SignIn() {
  return <SignInForm onSwitchToSignUp={noop} />;
}

function SignUp() {
  return <SignUpForm onSwitchToSignIn={noop} />;
}

function visibleLabels() {
  return agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== "more")
    .map((entry) => entry.label);
}

test("every sign-in control is named and visible to an agent", async () => {
  await renderForm(SignIn, "Welcome Back");

  expect(visibleLabels()).toEqual(
    expect.arrayContaining([
      "Email or username",
      "Password",
      "Sign In",
      "Need an account? Sign Up",
    ]),
  );
});

test("an agent signs in with a username", async () => {
  await renderForm(SignIn, "Welcome Back");

  const result = await agent.act({
    steps: [
      { ref: "Email or username", action: "setValue", args: ["ada"] },
      { ref: "Password", action: "setValue", args: ["correct horse battery"] },
      { ref: "Sign In", action: "press" },
    ],
  });

  expect(result.error?.message).toBeUndefined();
  await vi.waitFor(() =>
    expect(authCalls("/sign-in/username")).toEqual([
      { username: "ada", password: "correct horse battery" },
    ]),
  );
});

test("an agent reads a validation error after a bad sign-up", async () => {
  await renderForm(SignUp, "Create Account");

  await agent.act({
    steps: [
      { ref: "Name", action: "setValue", args: ["Ada Lovelace"] },
      { ref: "Username", action: "setValue", args: ["ada"] },
      { ref: "Email", action: "setValue", args: ["not-an-email"] },
      { ref: "Password", action: "setValue", args: ["correct horse battery"] },
      { ref: "Sign Up", action: "press" },
    ],
  });

  // The field's own error. A live region (role="status") also announces it
  // for a moment, so a bare text query can find two.
  expect(
    await screen.findByText("Invalid email address", { selector: '[data-slot="field-error"]' }),
  ).toBeTruthy();
  expect(authCalls("/sign-up/email")).toEqual([]);
});
