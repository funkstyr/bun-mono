import { useCallback, useMemo, useState } from "react";
import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";

import { cardKey } from "../card/card-labels";
import { HandListbox } from "../card/hand-listbox";
import type { Card, Seat } from "../engine";
import { SEAT_NAME } from "../seat/seat-utils";

type ReturnSelectorProps = {
  // Your whole hand, as the fan shows it.
  hand: ReadonlyArray<Card>;
  // The cards in it you may give back: your own deal (not the cards you were just handed).
  returnable: ReadonlyArray<Card>;
  target: Seat;
  returnsRemaining: number;
  onReturn: (cards: ReadonlyArray<Card>) => void;
  flying?: ReadonlySet<string> | undefined;
};

const NO_KEYS: Array<string> = [];

// A Tribute return, picked straight from your fan as a play is, then sent with "Return N".
export function ReturnSelector({
  hand,
  returnable,
  target,
  returnsRemaining,
  onReturn,
  flying,
}: ReturnSelectorProps): JSX.Element {
  const [selectedKeys, setSelectedKeys] = useState<Array<string>>(NO_KEYS);

  const returnableKeys = useMemo(() => new Set(returnable.map(cardKey)), [returnable]);

  const isDisabled = useCallback(
    (card: Card) => !returnableKeys.has(cardKey(card)),
    [returnableKeys],
  );

  const selected = useMemo(() => {
    const keys = new Set(selectedKeys);

    return hand.filter((c) => keys.has(cardKey(c)) && returnableKeys.has(cardKey(c)));
  }, [hand, returnableKeys, selectedKeys]);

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
    <section
      aria-label="Your seat"
      className="border-primary bg-primary/5 flex w-full flex-col gap-2 rounded-md border p-3 @max-[40rem]:p-2"
    >
      <HandListbox
        label={`Cards to return to ${SEAT_NAME[target]}: pick ${returnsRemaining} card${plural}`}
        hand={hand}
        selectedKeys={selectedKeys}
        onSelectedKeysChange={setSelectedKeys}
        isDisabled={isDisabled}
        fan
        flying={flying}
      />

      <Button
        focusableWhenDisabled
        disabled={!canSubmit}
        onClick={submit}
        className="self-end @max-[40rem]:h-11 @max-[40rem]:self-stretch"
      >
        Return {returnsRemaining}
      </Button>
    </section>
  );
}
