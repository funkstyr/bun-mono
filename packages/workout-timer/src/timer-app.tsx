import { useCallback, useMemo } from "react";

import { ListView } from "./list/list-view";
import { RunnerHost, WorkoutRunnerHost } from "./runner/runner-host";
import { EditorSheet } from "./set-editor/editor-sheet";
import type { EditorInitialValues } from "./set-editor/editor-sheet";
import { useTimers } from "./timer-store";
import { WorkoutEditor } from "./workout/workout-editor";

export type TimerView = "list" | "edit" | "run";

export type TimerKind = "set" | "workout";

export type TimerAppNavigate = (next: {
  view: TimerView;
  kind: TimerKind;
  id: string | null;
}) => void;

export type TimerAppProps = {
  view: TimerView;
  kind: TimerKind;
  id: string | null;
  onNavigate: TimerAppNavigate;
};

export function TimerApp({ view, kind, id, onNavigate }: TimerAppProps) {
  const sets = useTimers();

  const initialValues = useMemo<EditorInitialValues | undefined>(() => {
    if (view !== "edit" || kind !== "set" || !id) {
      return undefined;
    }

    const found = sets.find((s) => s.id === id);

    if (!found) {
      return undefined;
    }

    return { id: found.id, name: found.name, config: found.config };
  }, [view, kind, id, sets]);

  const closeSetEditor = useCallback(
    () => onNavigate({ view: "list", kind: "set", id: null }),
    [onNavigate],
  );

  const closeWorkoutEditor = useCallback(
    () => onNavigate({ view: "list", kind: "workout", id: null }),
    [onNavigate],
  );

  return (
    <>
      {view === "list" ? <ListView kind={kind} onNavigate={onNavigate} /> : null}
      {view === "edit" && kind === "set" ? (
        <EditorSheet open onClose={closeSetEditor} initialValues={initialValues} />
      ) : null}
      {view === "edit" && kind === "workout" ? (
        <WorkoutEditor id={id} onClose={closeWorkoutEditor} onNavigate={onNavigate} />
      ) : null}
      {view === "run" && kind === "set" && id ? (
        <RunnerHost key={id} setId={id} onNavigate={onNavigate} />
      ) : null}
      {view === "run" && kind === "workout" && id ? (
        <WorkoutRunnerHost key={id} workoutId={id} onNavigate={onNavigate} />
      ) : null}
    </>
  );
}
