import { useQuery } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";

import { Card, CardDescription, CardHeader, CardTitle } from "@projects/core-ui/card";
import { getUser } from "@/functions/get-user";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/dashboard")({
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
  head: () => ({ meta: [{ title: "Dashboard" }] }),
});

function RouteComponent() {
  const { session } = Route.useRouteContext();

  const privateData = useQuery(orpc.privateData.queryOptions());

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-6 pb-16 sm:pt-10">
      <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>

      <p className="text-muted-foreground mt-1 text-sm">Welcome back, {session?.user.name}.</p>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Private API</CardTitle>

          <CardDescription>
            {privateData.isLoading ? "Loading…" : (privateData.data?.message ?? "No response.")}
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
