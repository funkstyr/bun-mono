import { useCallback } from "react";
import type { JSX, ReactNode } from "react";

import { Field, FieldLabel } from "@bun-mono/core-ui/field";
import { Listbox, ListboxItem } from "@bun-mono/core-ui/listbox";

import type { Card } from "../engine";
import { cardKey, isRedSuit, rankLabel, SUIT_LABEL } from "./card-labels";

type HandListboxProps = {
  label: ReactNode;
  hand: ReadonlyArray<Card>;
  selectedKeys: Array<string>;
  onSelectedKeysChange: (keys: Array<string>) => void;
  isDisabled?: (card: Card) => boolean;
};

// A hand you pick cards from: a multiple-selection listbox, so a keyboard user or an agent
// reads every card and selects several at once. Options are valued by `cardKey`.
export function HandListbox({
  label,
  hand,
  selectedKeys,
  onSelectedKeysChange,
  isDisabled,
}: HandListboxProps): JSX.Element {
  const onValueChange = useCallback(
    (value: Array<string> | null) => onSelectedKeysChange(value ?? []),
    [onSelectedKeysChange],
  );

  return (
    <Field className="gap-1.5">
      <FieldLabel className="flex-wrap text-sm font-medium">{label}</FieldLabel>

      <Listbox
        multiple
        activation="manual"
        orientation="horizontal"
        value={selectedKeys}
        onValueChange={onValueChange}
        className="flex flex-wrap gap-1"
      >
        {hand.map((c) => (
          <ListboxItem
            key={cardKey(c)}
            value={cardKey(c)}
            disabled={isDisabled?.(c) ?? false}
            className={[
              "bg-background border-border hover:bg-accent flex h-12 w-9 flex-col items-center justify-center rounded border text-sm font-semibold transition",
              "data-selected:border-primary data-selected:bg-primary/20 data-selected:-translate-y-1",
              "data-disabled:not-data-selected:opacity-40 data-disabled:hover:bg-background",
              isRedSuit(c.suit) ? "text-red-600" : "text-foreground",
            ].join(" ")}
          >
            <span>{rankLabel(c.rank)}</span>
            <span>{SUIT_LABEL[c.suit]}</span>
          </ListboxItem>
        ))}
      </Listbox>

      {hand.length === 0 ? <span className="text-muted-foreground text-xs">Empty hand</span> : null}
    </Field>
  );
}
