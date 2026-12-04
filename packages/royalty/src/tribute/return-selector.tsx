import { useCallback, useMemo, useState } from "react";
import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";

import { cardKey } from "../card/card-labels";
import { HandListbox } from "../card/hand-listbox";
import type { Card, Seat } from "../engine";
import { SEAT_NAME } from "../seat/seat-utils";

type ReturnSelectorProps = {
  hand: ReadonlyArray<Card>;
  target: Seat;
  returnsRemaining: number;
  onReturn: (cards: ReadonlyArray<Card>) => void;
};

const NO_KEYS: Array<string> = [];

export function ReturnSelector({
  hand,
  target,
  returnsRemaining,
  onReturn,
}: ReturnSelectorProps): JSX.Element {
  const [selectedKeys, setSelectedKeys] = useState<Array<string>>(NO_KEYS);

  const selected = useMemo(() => {
    const keys = new Set(selectedKeys);

    return hand.filter((c) => keys.has(cardKey(c)));
  }, [hand, selectedKeys]);

  const canSubmit = selected.length === returnsRemaining;

  const submit = useCallback(() => {
    if (!canSubmit) {
      return;
    }

    onReturn(selected);
    setSelectedKeys(NO_KEYS);
  }, [canSubmit, onReturn, selected]);

  const plural = returnsRemaining === 1 ? "" : "s";

  return (
    <div className="border-border flex flex-col gap-2 rounded-md border p-3">
      <HandListbox
        label={`Cards to return to ${SEAT_NAME[target]}: pick ${returnsRemaining} card${plural}`}
        hand={hand}
        selectedKeys={selectedKeys}
        onSelectedKeysChange={setSelectedKeys}
      />

      <Button
        size="sm"
        focusableWhenDisabled
        disabled={!canSubmit}
        onClick={submit}
        className="self-end"
      >
        Return ({selected.length}/{returnsRemaining})
      </Button>
    </div>
  );
}
