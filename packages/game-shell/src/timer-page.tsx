import { useCallback, useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";

import { GameHeader } from "@projects/core-ui/game-header";
import { Skeleton } from "@projects/core-ui/skeleton";
import { useIsClient } from "@projects/core-ui/use-is-client";
import { TimerApp } from "@projects/workout-timer/timer-app";
import type { TimerKind, TimerView } from "@projects/workout-timer/timer-app";
import { useTimers, useWorkouts } from "@projects/workout-timer/timer-store";

import type { TimerSearch } from "./timer-search";
import { useDocumentTitle } from "./use-document-title";

function pickDefaultKind(workoutsLen: number, setsLen: number): TimerKind {
  if (workoutsLen > 0) {
    return "workout";
  }

  if (setsLen > 0) {
    return "set";
  }

  return "workout";
}

// The workout timer, with its screen kept in the URL (`/timer?view&kind&id`).
export function TimerPage({ search }: { search: TimerSearch }): React.ReactElement {
  useDocumentTitle("Workout Timer");

  const navigate = useNavigate();

  // Saved timers live in localStorage, so the default kind can only be
  // resolved once rendering on the client.
  const isClient = useIsClient();

  const sets = useTimers();

  const workouts = useWorkouts();

  const handleNavigate = useCallback(
    (next: { view: TimerView; kind: TimerKind; id: string | null }) => {
      void navigate({
        to: "/timer",
        search: { view: next.view, kind: next.kind, id: next.id ?? undefined },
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
      search: { view: search.view, kind: resolvedKind, id: search.id },
    });
  }, [isClient, search.kind, search.view, search.id, resolvedKind, navigate]);

  return (
    <>
      <GameHeader title="Workout Timer" className="max-w-2xl" />

      {!isClient || resolvedKind === null ? (
        <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-8">
          <Skeleton className="h-6 w-72" />
        </div>
      ) : (
        <TimerApp
          view={search.view}
          kind={resolvedKind}
          id={search.id ?? null}
          onNavigate={handleNavigate}
        />
      )}
    </>
  );
}
