import type { JSX } from "react";

import { Button } from "@bun-mono/core-ui/button";
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
} from "@bun-mono/core-ui/progress";

import { getAction } from "../content/catalog";
import { completionProgress } from "../engine/engine";
import type { ActiveAction } from "../engine/engine";
import { useNow } from "../use-now";

type ActiveActionBarProps = {
  activeAction: ActiveAction | null;
  onStop: () => void;
};

export function ActiveActionBar({ activeAction, onStop }: ActiveActionBarProps): JSX.Element {
  const now = useNow(activeAction !== null);

  if (activeAction === null) {
    return (
      <section className="border-border text-muted-foreground rounded-md border p-3 text-sm">
        No Active Action. Pick an Action to start training.
      </section>
    );
  }

  const action = getAction(activeAction.actionId);
  const percent = Math.round(completionProgress(activeAction, now) * 100);

  return (
    <section className="border-primary bg-primary/5 flex items-center gap-4 rounded-md border p-3">
      <Progress value={percent} className="flex-1">
        <ProgressLabel>Active Action: {action.name}</ProgressLabel>

        <ProgressTrack className="h-2 rounded-full">
          <ProgressIndicator className="rounded-full" />
        </ProgressTrack>
      </Progress>

      <Button type="button" variant="outline" size="sm" onClick={onStop}>
        Stop
      </Button>
    </section>
  );
}
