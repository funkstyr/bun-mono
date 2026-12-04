import { useCallback, useMemo } from "react";
import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";

import { RANK_ORDER, SUIT_ORDER } from "../engine";
import type { Card } from "../engine";
import { cardKey, cardText, isRedSuit, rankLabel, SUIT_LABEL, suitClassName } from "./card-labels";

type CardGridProps = {
  askerHand: ReadonlyArray<Card>;
  missed: ReadonlyArray<Card>;
  received: ReadonlyArray<Card>;
  interactive: boolean;
  onPick: (card: Card) => void;
  viewerIsTarget: boolean;
};

const GRID_STYLE = {
  gridTemplateColumns: `repeat(${RANK_ORDER.length}, minmax(0, 1fr))`,
};

const ALL_CARDS: ReadonlyArray<Card> = SUIT_ORDER.flatMap((suit) =>
  RANK_ORDER.map((rank) => ({ rank, suit })),
);

export function CardGrid({
  askerHand,
  missed,
  received,
  interactive,
  onPick,
  viewerIsTarget,
}: CardGridProps): JSX.Element {
  const dimmedKeys = useMemo(() => {
    const set = new Set<string>();

    for (const c of askerHand) {
      set.add(cardKey(c));
    }

    for (const c of missed) {
      set.add(cardKey(c));
    }

    for (const c of received) {
      set.add(cardKey(c));
    }

    return set;
  }, [askerHand, missed, received]);

  const receivedKeys = useMemo(() => new Set(received.map(cardKey)), [received]);
  const missedKeys = useMemo(() => new Set(missed.map(cardKey)), [missed]);

  return (
    <fieldset
      className="m-0 grid w-full min-w-0 gap-1 border-0 p-0"
      style={GRID_STYLE}
      aria-label={viewerIsTarget ? "Cards the asker can ask for" : "Cards to ask for"}
    >
      {ALL_CARDS.map((c) => {
        const k = cardKey(c);
        const isReceived = receivedKeys.has(k);
        const isMissed = missedKeys.has(k);
        const dim = dimmedKeys.has(k) && !isReceived && !isMissed;
        const disabled = !interactive || isReceived || isMissed || dim;

        return (
          <GridCell
            key={k}
            card={c}
            isReceived={isReceived}
            isMissed={isMissed}
            dim={dim}
            disabled={disabled}
            interactive={interactive}
            onPick={onPick}
          />
        );
      })}
    </fieldset>
  );
}

type CellState = "received" | "missed" | "dim" | "open" | "shown";

function cellState(flags: {
  isReceived: boolean;
  isMissed: boolean;
  dim: boolean;
  interactive: boolean;
}): CellState {
  if (flags.isReceived) {
    return "received";
  }

  if (flags.isMissed) {
    return "missed";
  }

  if (flags.dim) {
    return "dim";
  }

  return flags.interactive ? "open" : "shown";
}

// The name carries the card's state, so an agent sees hits and misses without the colours.
const CELL_NAME: Record<CellState, (card: string) => string> = {
  received: (card) => `${card} received`,
  missed: (card) => `${card} missed`,
  dim: (card) => `${card} in the asker's hand`,
  open: (card) => `Ask for ${card}`,
  shown: (card) => card,
};

const CELL_CLASS: Record<CellState, string> = {
  received: "border-green-500 bg-green-100 text-green-800",
  missed: "border-red-300 bg-red-50 text-red-700 line-through",
  dim: "border-border text-muted-foreground bg-muted opacity-50",
  open: "bg-background border-border hover:bg-accent",
  shown: "border-border bg-background",
};

// Received and missed cells keep their light green / red fill in dark mode too, so their red
// suits stay red-700; every other cell is on a themed surface.
function redSuitClassName(state: CellState, suit: Card["suit"]): string {
  if (!isRedSuit(suit) || state === "missed") {
    return "";
  }

  return state === "received" ? "text-red-700" : suitClassName(suit);
}

type GridCellProps = {
  card: Card;
  isReceived: boolean;
  isMissed: boolean;
  dim: boolean;
  disabled: boolean;
  interactive: boolean;
  onPick: (card: Card) => void;
};

function GridCell({
  card,
  isReceived,
  isMissed,
  dim,
  disabled,
  interactive,
  onPick,
}: GridCellProps): JSX.Element {
  const handleClick = useCallback(() => onPick(card), [onPick, card]);

  const state = cellState({ isReceived, isMissed, dim, interactive });

  return (
    <Button
      variant="ghost"
      disabled={disabled}
      onClick={handleClick}
      aria-label={CELL_NAME[state](cardText(card))}
      className={[
        // 13 rank columns can't each be 44px wide on a phone: let cells shrink (still 44px tall).
        "flex h-10 w-full flex-col items-center justify-center gap-0 rounded border p-0 text-xs font-semibold transition disabled:opacity-100 pointer-coarse:min-w-0",
        CELL_CLASS[state],
        redSuitClassName(state, card.suit),
      ].join(" ")}
    >
      <span>{rankLabel(card.rank)}</span>
      <span>{SUIT_LABEL[card.suit]}</span>
    </Button>
  );
}
