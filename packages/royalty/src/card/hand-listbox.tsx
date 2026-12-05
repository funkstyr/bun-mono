import { useCallback, useMemo } from "react";
import type { CSSProperties, JSX, ReactNode } from "react";

import { Field, FieldLabel } from "@projects/core-ui/field";
import { Listbox, ListboxItem } from "@projects/core-ui/listbox";
import { viewTransitionName } from "@projects/core-ui/view-transition";

import type { Card } from "../engine";
import { cardKey, rankLabel, SUIT_LABEL, suitClassName } from "./card-labels";
import { fanLayout, rankGroups } from "./fan-layout";
import { useRowWidth } from "./use-row-width";

// A card in a hand: 44×48, its rank and suit in the top-left corner, where a fan leaves it showing.
const FAN_CARD_WIDTH_PX = 44;

// Each card in a fan keeps at least this much showing, the full 48px high: a deliberate
// exception to the 44×44 target rule, within WCAG 2.5.8's 24px minimum, so 13 cards fit one row
// on a phone. Every other control stays 44px.
const FAN_MIN_STRIP_PX = 24;

// How far a selected card lifts out of a fan.
const FAN_LIFT_PX = 12;

// Opaque even when selected (a gradient over the background, not a translucent background), so
// a fan's overlapped cards never show through each other. A card you can't play dims its face.
// Only `transform` moves, on the motion tokens.
const CARD = [
  "bg-background border-border hover:bg-accent flex h-12 w-11 flex-col items-start justify-start gap-0.5 rounded border px-1 py-1 text-sm leading-none font-semibold",
  "data-selected:border-primary data-selected:from-primary/20 data-selected:to-primary/20 data-selected:bg-linear-to-b",
  "data-disabled:hover:bg-background data-disabled:not-data-selected:*:opacity-40",
  "transition-transform duration-(--motion-fast) ease-(--ease-card)",
].join(" ");

// In a fan the cards are placed and lifted by `transform` alone, so a lift, or the row spreading
// out as cards leave it, eases on the card spring (instant under reduced motion). Later cards lie
// on earlier ones; a keyboard-focused card comes to the top.
const FAN_CARD = "absolute bottom-0 left-0 focus-visible:z-10";

const NO_STYLE: CSSProperties = {};

type HandListboxProps = {
  label: ReactNode;
  hand: ReadonlyArray<Card>;
  selectedKeys: Array<string>;
  onSelectedKeysChange: (keys: Array<string>) => void;
  isDisabled?: (card: Card) => boolean;
  // One overlapping row (your hand at the Table) instead of rows that wrap (a Tribute return).
  fan?: boolean;
  // Cards (by key) named for a view transition, as they leave the hand for the Table.
  flying?: ReadonlySet<string> | undefined;
};

const NOT_FLYING: ReadonlySet<string> = new Set();

// A hand you pick cards from: a multiple-selection listbox, so a keyboard user or an agent
// reads every card and selects several at once. Options are valued by `cardKey`.
export function HandListbox({
  label,
  hand,
  selectedKeys,
  onSelectedKeysChange,
  isDisabled,
  fan = false,
  flying = NOT_FLYING,
}: HandListboxProps): JSX.Element {
  const [rowRef, rowWidth] = useRowWidth();

  const onValueChange = useCallback(
    (value: Array<string> | null) => onSelectedKeysChange(value ?? []),
    [onSelectedKeysChange],
  );

  // Each card's place in the fan, lifted when selected; nothing outside a fan.
  const styles = useMemo((): Array<CSSProperties> => {
    if (!fan) {
      return hand.map(() => NO_STYLE);
    }

    const selected = new Set(selectedKeys);

    const { offsets } = fanLayout({
      groups: rankGroups(hand),
      width: rowWidth,
      cardWidth: FAN_CARD_WIDTH_PX,
      minStrip: FAN_MIN_STRIP_PX,
    });

    return hand.map((c, i) => {
      const lift = selected.has(cardKey(c)) ? -FAN_LIFT_PX : 0;

      return { transform: `translate(${offsets[i] ?? 0}px, ${lift}px)` };
    });
  }, [fan, hand, rowWidth, selectedKeys]);

  const named = useMemo(
    (): Array<CSSProperties> =>
      hand.map((c, i) => {
        const style = styles[i] ?? NO_STYLE;
        const key = cardKey(c);

        return flying.has(key)
          ? { ...style, viewTransitionName: viewTransitionName("card", key) }
          : style;
      }),
    [flying, hand, styles],
  );

  return (
    <Field className="gap-1.5">
      <FieldLabel className="flex-wrap text-sm font-medium">{label}</FieldLabel>

      <div ref={fan ? rowRef : undefined} className="w-full">
        <Listbox
          multiple
          activation="manual"
          orientation="horizontal"
          value={selectedKeys}
          onValueChange={onValueChange}
          className={fan ? "relative h-15 w-full" : "flex flex-wrap gap-1"}
        >
          {hand.map((c, i) => (
            <ListboxItem
              key={cardKey(c)}
              value={cardKey(c)}
              disabled={isDisabled?.(c) ?? false}
              style={named[i] ?? NO_STYLE}
              className={`${CARD} ${fan ? FAN_CARD : "data-selected:-translate-y-1"} ${suitClassName(c.suit)}`}
            >
              <span>{rankLabel(c.rank)}</span>
              <span>{SUIT_LABEL[c.suit]}</span>
            </ListboxItem>
          ))}
        </Listbox>
      </div>

      {hand.length === 0 ? <span className="text-muted-foreground text-xs">Empty hand</span> : null}
    </Field>
  );
}
