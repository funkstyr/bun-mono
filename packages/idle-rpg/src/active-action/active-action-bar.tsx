import type { JSX } from "react";

import { Button } from "@bun-mono/core-ui/button";
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
} from "@bun-mono/core-ui/progress";

import { getAction } from "../content/catalog";
import { ITEM_NAMES } from "../content/items";
import { completionProgress } from "../engine/engine";
import type { ActiveAction, Save, StopReason } from "../engine/engine";
import { useNow } from "../use-now";

type ActiveActionBarProps = {
  activeAction: ActiveAction | null;
  items: Save["items"];
  stopReason: StopReason | null;
  onStop: () => void;
};

const stopReasonLabel = (reason: StopReason): string =>
  reason.kind === "stopped" ? "Stopped." : `Out of ${ITEM_NAMES[reason.item].toLowerCase()}.`;

export function ActiveActionBar({
  activeAction,
  items,
  stopReason,
  onStop,
}: ActiveActionBarProps): JSX.Element {
  const now = useNow(activeAction !== null);

  if (activeAction === null) {
    return (
      <output className="border-border text-muted-foreground block rounded-md border p-3 text-sm">
        {stopReason === null ? null : (
          <strong className="text-foreground font-medium">{stopReasonLabel(stopReason)} </strong>
        )}
        Pick an Action to start training.
      </output>
    );
  }

  const action = getAction(activeAction.actionId);
  const percent = Math.round(completionProgress(activeAction, items, now) * 100);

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
