import { useCallback, useId } from "react";
import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@projects/core-ui/card";

import type { Action, ItemStack } from "../content/action";
import { ITEM_NAMES } from "../content/items";
import type { StartRefusal } from "../engine/engine";
import { formatSeconds } from "../format";
import { ActionIcon } from "../icons/item-icon";
import { LockIcon } from "../icons/lock-icon";
import { actionTitle } from "./action-title";

type ActionCardProps = {
  action: Action;
  running: boolean;
  intervalMs: number;
  refusal: StartRefusal | null;
  onStart: (action: Action) => void;
};

const stackLabel = ({ item, count }: ItemStack): string => `${count} × ${ITEM_NAMES[item]}`;

const refusalLabel = (refusal: StartRefusal): string =>
  refusal.kind === "level"
    ? `Locked until Level ${refusal.level}`
    : `Not enough ${ITEM_NAMES[refusal.item]}`;

export function ActionCard({
  action,
  running,
  intervalMs,
  refusal,
  onStart,
}: ActionCardProps): JSX.Element {
  const reasonId = useId();

  const handleStart = useCallback(() => {
    onStart(action);
  }, [action, onStart]);

  const outputs = action.outputs.map(stackLabel).join(", ");
  const locked = refusal?.kind === "level";

  return (
    <Card
      size="sm"
      className={running ? "ring-primary ring-2" : locked ? "bg-muted/40" : undefined}
    >
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ActionIcon action={action} className="size-6 shrink-0" />
          {actionTitle(action)}
        </CardTitle>

        {running ? <span className="text-primary text-xs font-medium">Running</span> : null}
      </CardHeader>

      <CardContent className="grid gap-2">
        <div className="flex items-end justify-between gap-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
            {action.inputs.length === 0 ? null : (
              <>
                <dt className="text-muted-foreground">Uses</dt>
                <dd>{action.inputs.map(stackLabel).join(", ")}</dd>
              </>
            )}

            <dt className="text-muted-foreground">Makes</dt>
            <dd>{outputs}</dd>
            <dt className="text-muted-foreground">Takes</dt>
            <dd>
              {formatSeconds(intervalMs)}
              {intervalMs < action.intervalMs ? " (Tool bonus)" : null}
            </dd>
            <dt className="text-muted-foreground">XP</dt>
            <dd>{action.xp}</dd>
            <dt className="text-muted-foreground">Needs</dt>
            <dd>Level {action.levelRequirement}</dd>
          </dl>

          <div className="flex shrink-0 items-center gap-2">
            {locked ? (
              <span
                aria-hidden="true"
                className="bg-muted text-muted-foreground inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.65rem] font-semibold"
              >
                <LockIcon className="size-3" />
                Lv {refusal.level}
              </span>
            ) : null}

            <Button
              type="button"
              size="sm"
              variant={locked ? "outline" : "default"}
              disabled={running || refusal !== null}
              focusableWhenDisabled
              aria-label={`Start ${action.name}`}
              aria-describedby={refusal === null ? undefined : reasonId}
              onClick={handleStart}
            >
              Start
            </Button>
          </div>
        </div>

        {refusal === null ? null : (
          <p
            id={reasonId}
            className={
              locked
                ? "text-muted-foreground text-xs"
                : "text-xs font-medium text-amber-700 dark:text-amber-400"
            }
          >
            {refusalLabel(refusal)}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
