import { useCallback, useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { type } from "arktype";

import { Skeleton } from "@projects/core-ui/skeleton";
import { useIsClient } from "@projects/core-ui/use-is-client";
import { TimerApp } from "@projects/workout-timer/timer-app";
import type { TimerKind, TimerView } from "@projects/workout-timer/timer-app";
import { useTimers, useWorkouts } from "@projects/workout-timer/use-timers";

const timerSearchSchema = type({
  "view?": "'list' | 'edit' | 'run' | undefined",
  "kind?": "'set' | 'workout' | undefined",
  "id?": "string | undefined",
});

type TimerSearch = {
  view: TimerView;
  kind: TimerKind | undefined;
  id: string | undefined;
};

export const Route = createFileRoute("/timer")({
  component: RouteComponent,
  validateSearch: (search): TimerSearch => {
    const parsed = timerSearchSchema(search);

    if (parsed instanceof type.errors) {
      return { view: "list", kind: undefined, id: undefined };
    }

    return {
      view: parsed.view ?? "list",
      kind: parsed.kind,
      id: parsed.id,
    };
  },
});

function pickDefaultKind(workoutsLen: number, setsLen: number): TimerKind {
  if (workoutsLen > 0) {
    return "workout";
  }

  if (setsLen > 0) {
    return "set";
  }

  return "workout";
}

function RouteComponent() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/timer" });

  // Saved timers live in localStorage, so the default kind can only be
  // resolved once rendering on the client.
  const isClient = useIsClient();

  const sets = useTimers();
  const workouts = useWorkouts();

  useEffect(() => {
    document.title = "Workout Timer";
  }, []);

  const handleNavigate = useCallback(
    (next: { view: TimerView; kind: TimerKind; id: string | null }) => {
      void navigate({
        to: "/timer",
        search: () => ({
          view: next.view,
          kind: next.kind,
          id: next.id ?? undefined,
        }),
      });
    },
    [navigate],
  );

  const resolvedKind: TimerKind | null = isClient
    ? (search.kind ?? pickDefaultKind(workouts.length, sets.length))
    : null;

  useEffect(() => {
    if (!isClient) {
      return;
    }

    if (search.kind !== undefined) {
      return;
    }

    if (resolvedKind === null) {
      return;
    }

    void navigate({
      to: "/timer",
      replace: true,
      search: () => ({
        view: search.view,
        kind: resolvedKind,
        id: search.id,
      }),
    });
  }, [isClient, search.kind, search.view, search.id, resolvedKind, navigate]);

  if (!isClient || resolvedKind === null) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-8">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-6 w-72" />
      </div>
    );
  }

  return (
    <TimerApp
      view={search.view}
      kind={resolvedKind}
      id={search.id ?? null}
      onNavigate={handleNavigate}
    />
  );
}
