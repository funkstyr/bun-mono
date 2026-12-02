import { useCallback } from "react";
import type { JSX } from "react";

import { Button } from "@bun-mono/core-ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@bun-mono/core-ui/card";

import type { Action, ItemStack } from "../content/action";
import { ITEM_NAMES } from "../content/items";
import { formatSeconds } from "../format";

type ActionCardProps = {
  action: Action;
  running: boolean;
  onStart: (action: Action) => void;
};

const stackLabel = ({ item, count }: ItemStack): string => `${count} × ${ITEM_NAMES[item]}`;

export function ActionCard({ action, running, onStart }: ActionCardProps): JSX.Element {
  const handleStart = useCallback(() => {
    onStart(action);
  }, [action, onStart]);

  const outputs = action.outputs.map(stackLabel).join(", ");
  const inputs = action.inputs.length > 0 ? action.inputs.map(stackLabel).join(", ") : "Nothing";

  return (
    <Card size="sm" className={running ? "ring-primary" : undefined}>
      <CardHeader>
        <CardTitle>{action.name}</CardTitle>

        {running ? <span className="text-primary text-xs font-medium">Running</span> : null}
      </CardHeader>

      <CardContent className="flex items-end justify-between gap-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
          <dt className="text-muted-foreground">Uses</dt>
          <dd>{inputs}</dd>
          <dt className="text-muted-foreground">Makes</dt>
          <dd>{outputs}</dd>
          <dt className="text-muted-foreground">Takes</dt>
          <dd>{formatSeconds(action.intervalMs)}</dd>
          <dt className="text-muted-foreground">XP</dt>
          <dd>{action.xp}</dd>
          <dt className="text-muted-foreground">Needs</dt>
          <dd>Level {action.levelRequirement}</dd>
        </dl>

        <Button
          type="button"
          size="sm"
          disabled={running}
          aria-label={`Start ${action.name}`}
          onClick={handleStart}
        >
          Start
        </Button>
      </CardContent>
    </Card>
  );
}
