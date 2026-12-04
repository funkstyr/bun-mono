import { createFileRoute, redirect } from "@tanstack/react-router";

import { DangerZoneSection } from "@/components/account/danger-zone-section";
import { PasswordSection } from "@/components/account/password-section";
import { ProfileSection } from "@/components/account/profile-section";
import { SessionsSection } from "@/components/account/sessions-section";
import { ThemeSection } from "@/components/account/theme-section";
import { getUser } from "@/functions/get-user";

export const Route = createFileRoute("/account")({
  component: RouteComponent,
  beforeLoad: async () => {
    const session = await getUser();

    return { session };
  },
  loader: async ({ context }) => {
    if (!context.session) {
      redirect({ to: "/login", throw: true });
    }
  },
  head: () => ({ meta: [{ title: "Account" }] }),
});

function RouteComponent() {
  const { session } = Route.useRouteContext();

  if (!session) {
    return null;
  }

  return (
    <div className="overflow-y-auto">
      <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-8">
        <h1 className="text-xl font-semibold">Account</h1>

        <ThemeSection />

        <ProfileSection user={session.user} />

        <PasswordSection />

        <SessionsSection />

        <DangerZoneSection user={session.user} />
      </div>
    </div>
  );
}
