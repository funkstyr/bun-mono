import { useCallback } from "react";

import { Tabs, TabsList, TabsPanel, TabsTab } from "@bun-mono/core-ui/tabs";

import type { TimerAppNavigate, TimerKind } from "../timer-app";
import { SetsList } from "./sets-list";
import { WorkoutsList } from "./workouts-list";

export type ListViewProps = {
  kind: TimerKind;
  onNavigate: TimerAppNavigate;
};

const isTimerKind = (value: string): value is TimerKind => value === "set" || value === "workout";

export function ListView({ kind, onNavigate }: ListViewProps) {
  const onValueChange = useCallback(
    (value: string | null) => {
      if (value !== null && isTimerKind(value)) {
        onNavigate({ view: "list", kind: value, id: null });
      }
    },
    [onNavigate],
  );

  return (
    <Tabs value={kind} onValueChange={onValueChange} className="mx-auto w-full max-w-2xl px-4 py-8">
      <TabsList aria-label="Timer library">
        <TabsTab value="workout">Workouts</TabsTab>
        <TabsTab value="set">Sets</TabsTab>
      </TabsList>

      <TabsPanel value="workout" className="pt-4">
        <WorkoutsList onNavigate={onNavigate} />
      </TabsPanel>

      <TabsPanel value="set" className="pt-4">
        <SetsList onNavigate={onNavigate} />
      </TabsPanel>
    </Tabs>
  );
}
