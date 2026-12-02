import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { createAgent } from "@projects/core-ui/ui-agent";

import { DangerZoneSection } from "./danger-zone-section";
import { PasswordSection } from "./password-section";
import { ProfileSection } from "./profile-section";

const agent = createAgent();

afterEach(cleanup);

const user = { name: "Ada Lovelace", username: "ada", displayUsername: "Ada" };

function AccountSections() {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <ProfileSection user={user} />

      <PasswordSection />

      <DangerZoneSection user={user} />
    </QueryClientProvider>
  );
}

// DeleteAccountDialog navigates after deleting, so the sections render inside a real router.
async function renderAccount() {
  const router = createRouter({
    routeTree: createRootRoute({ component: AccountSections }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });

  render(<RouterProvider router={router} />);

  await screen.findByText("Delete account");
}

function visibleEntries() {
  return agent.snapshot().filter((entry) => !entry.offPage && entry.component !== "more");
}

test("every account control is named and visible to an agent", async () => {
  await renderAccount();

  const entries = visibleEntries();

  expect(entries.filter((entry) => !entry.label).map((entry) => entry.ref)).toEqual([]);

  expect(entries.map((entry) => entry.label)).toEqual(
    expect.arrayContaining([
      "Name",
      "Username",
      "Save profile",
      "Current password",
      "New password",
      "Confirm password",
      "Update password",
      "Delete account",
    ]),
  );
});

test("an agent can edit the profile name", async () => {
  await renderAccount();

  const result = await agent.act({
    steps: [{ ref: "Name", action: "setValue", args: ["Grace Hopper"] }],
  });

  expect(result.error?.message).toBeUndefined();
  expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("Grace Hopper");
});

test("an agent can fill a password but never read it back", async () => {
  await renderAccount();

  const result = await agent.act({
    steps: [{ ref: "New password", action: "setValue", args: ["correct horse battery"] }],
  });

  expect(result.error?.message).toBeUndefined();
  expect(JSON.stringify(visibleEntries())).not.toContain("correct horse battery");
});

test("an agent cannot delete the account without a person", async () => {
  await renderAccount();

  const result = await agent.act({
    steps: [
      { ref: "Delete account", action: "press" },
      { ref: "Type your username Ada to confirm", action: "setValue", args: ["ada"] },
      { ref: "Delete your account?", action: "press", args: ["Delete my account"] },
    ],
  });

  expect(result.ok).toBe(false);
  expect(result.error?.message).toMatch(/person/i);
});
