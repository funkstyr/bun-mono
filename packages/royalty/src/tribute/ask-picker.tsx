import { useCallback, useMemo, useState } from "react";
import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";

import { askStates, rankAllKnown } from "../card/ask-state";
import type { AskState } from "../card/ask-state";
import { cardText, rankLabel, SUIT_LABEL, suitClassName } from "../card/card-labels";
import { RANK_ORDER, SUIT_ORDER } from "../engine";
import type { Card, Rank, Suit, TributeState } from "../engine";
import { SEAT_NAME } from "../seat/seat-utils";

type AskPickerProps = {
  // The tribute you're asking in, and your own cards (crossed out: no use asking for them).
  current: TributeState;
  askerHand: ReadonlyArray<Card>;
  onAsk: (card: Card) => void;
};

// Full-size targets, and a card you can't usefully ask for crossed out.
const PICK = "h-11 min-w-0 px-0 text-base font-semibold";

const GROUP = "m-0 grid min-w-0 gap-1 border-0 p-0";

const KNOWN = "line-through decoration-2 opacity-50";

// A suit button's name carries what you know of the card, as the 52-card grid's do.
const SUIT_NAME: Record<AskState, (card: string) => string> = {
  open: (card) => `Ask for ${card}`,
  held: (card) => `${card} in your hand`,
  missed: (card) => `${card} missed`,
  received: (card) => `${card} received`,
};

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;

// The asker's dock on a phone: name a card in two taps, a rank (13 buttons in two rows) then a
// suit (4). Cards you hold, missed or already received are crossed out; the asks left and the
// cards received are counted.
export function AskPicker({ current, askerHand, onAsk }: AskPickerProps): JSX.Element {
  const [rank, setRank] = useState<Rank | null>(null);

  const stateOf = useMemo(
    () => askStates({ askerHand, missed: current.missed, received: current.received }),
    [askerHand, current.missed, current.received],
  );

  const ask = useCallback(
    (card: Card) => {
      setRank(null);
      onAsk(card);
    },
    [onAsk],
  );

  const changeRank = useCallback(() => setRank(null), []);

  const outOfAsks = current.capRemaining === 0;

  const counts = `${plural(current.capRemaining, "ask")} left · ${current.received.length} of ${current.cardsToReceive} received`;

  return (
    <section
      aria-label="Ask for a card"
      className="border-primary bg-primary/5 flex flex-col gap-2 rounded-md border p-2"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
        <span className="font-medium">
          {rank === null
            ? `Ask ${SEAT_NAME[current.target]} for a card: pick a rank`
            : `Pick the suit of the ${rankLabel(rank)}`}
        </span>

        <span className="text-muted-foreground text-xs">{counts}</span>
      </header>

      {rank === null ? (
        <fieldset aria-label="Rank to ask for" className={`${GROUP} grid-cols-7`}>
          {RANK_ORDER.map((r) => (
            <RankButton
              key={r}
              rank={r}
              known={rankAllKnown(stateOf, r)}
              disabled={outOfAsks}
              onPick={setRank}
            />
          ))}
        </fieldset>
      ) : (
        <div className="flex flex-col gap-1">
          <fieldset
            aria-label={`Suit of the ${rankLabel(rank)}`}
            className={`${GROUP} grid-cols-4`}
          >
            {SUIT_ORDER.map((suit) => (
              <SuitButton
                key={suit}
                rank={rank}
                suit={suit}
                state={stateOf({ rank, suit })}
                disabled={outOfAsks}
                onAsk={ask}
              />
            ))}
          </fieldset>

          <Button variant="ghost" className="h-11" onClick={changeRank}>
            Change rank
          </Button>
        </div>
      )}
    </section>
  );
}

type RankButtonProps = {
  rank: Rank;
  known: boolean;
  disabled: boolean;
  onPick: (rank: Rank) => void;
};

function RankButton({ rank, known, disabled, onPick }: RankButtonProps): JSX.Element {
  const pick = useCallback(() => onPick(rank), [onPick, rank]);

  return (
    <Button
      variant="outline"
      disabled={disabled || known}
      onClick={pick}
      className={`${PICK} ${known ? KNOWN : ""}`}
    >
      {rankLabel(rank)}

      {known ? <span className="sr-only"> (all known)</span> : null}
    </Button>
  );
}

type SuitButtonProps = {
  rank: Rank;
  suit: Suit;
  state: AskState;
  disabled: boolean;
  onAsk: (card: Card) => void;
};

function SuitButton({ rank, suit, state, disabled, onAsk }: SuitButtonProps): JSX.Element {
  const card = useMemo(() => ({ rank, suit }), [rank, suit]);

  const ask = useCallback(() => onAsk(card), [onAsk, card]);

  const known = state !== "open";

  return (
    <Button
      variant="outline"
      disabled={disabled || known}
      onClick={ask}
      aria-label={SUIT_NAME[state](cardText(card))}
      className={`${PICK} ${suitClassName(card.suit)} ${known ? KNOWN : ""}`}
    >
      {rankLabel(card.rank)}
      {SUIT_LABEL[card.suit]}
    </Button>
  );
}
