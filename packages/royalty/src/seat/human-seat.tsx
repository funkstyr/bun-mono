import { useCallback, useMemo, useState } from "react";
import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";

import { CardFace } from "../card/card-face";
import { cardKey, cardText, handLabel } from "../card/card-labels";
import { HandListbox } from "../card/hand-listbox";
import { beats, classifyHand, enumerateLegalPlays, rankIndex } from "../engine";
import type { Card, Hand, HandType, Seat } from "../engine";

type HumanSeatProps = {
  seat: Seat;
  hand: ReadonlyArray<Card>;
  active: boolean;
  top: Hand | null;
  lastPlayer: Seat | null;
  finished: boolean;
  passing: boolean;
  onPlay: (cards: ReadonlyArray<Card>) => void;
  onPass: () => void;
};

const NO_KEYS: Array<string> = [];

export function HumanSeat({
  seat,
  hand,
  active,
  top,
  lastPlayer,
  finished,
  passing,
  onPlay,
  onPass,
}: HumanSeatProps): JSX.Element {
  const [selectedKeys, setSelectedKeys] = useState<Array<string>>(NO_KEYS);

  const selectedCards = useMemo(() => {
    const keys = new Set(selectedKeys);

    return hand.filter((c) => keys.has(cardKey(c)));
  }, [hand, selectedKeys]);

  const candidate = useMemo(() => classifyHand(selectedCards), [selectedCards]);
  const canPlay = active && candidate !== null && (top === null || beats(candidate, top));
  const canPass = active && top !== null;

  const legalPlays = useMemo(
    () => (active ? enumerateLegalPlays(hand, top) : []),
    [active, hand, top],
  );

  const quickPlays = useMemo(
    () => sortPlays(dedupePlays(legalPlays.filter((p) => p.type !== "single"))),
    [legalPlays],
  );

  const playableKeys = useMemo(() => {
    const set = new Set<string>();

    for (const p of legalPlays) {
      for (const c of p.cards) {
        set.add(cardKey(c));
      }
    }

    return set;
  }, [legalPlays]);

  const isDisabled = useCallback(
    (card: Card) => !active || !playableKeys.has(cardKey(card)),
    [active, playableKeys],
  );

  const pickQuickPlay = useCallback((play: Hand) => {
    setSelectedKeys(play.cards.map(cardKey));
  }, []);

  const submitPlay = useCallback(() => {
    if (!canPlay) {
      return;
    }

    onPlay(selectedCards);
    setSelectedKeys(NO_KEYS);
  }, [canPlay, onPlay, selectedCards]);

  const submitPass = useCallback(() => {
    if (!canPass) {
      return;
    }

    onPass();
    setSelectedKeys(NO_KEYS);
  }, [canPass, onPass]);

  const handStatus = useMemo(
    () => <HandStatus active={active} finished={finished} top={top} lastPlayer={lastPlayer} />,
    [active, finished, top, lastPlayer],
  );

  return (
    <section
      aria-label="Your seat"
      className={[
        "relative flex w-full flex-col gap-2 rounded-md border p-3",
        active ? "border-primary bg-primary/5" : "border-border",
        finished ? "opacity-60" : "",
      ].join(" ")}
    >
      <header className="flex items-center justify-between">
        <span className="text-sm font-medium">
          You (Seat {seat})
          {finished ? <span className="text-muted-foreground ml-2 text-xs">finished</span> : null}
        </span>

        <div className="flex items-center gap-2">
          <SelectionBadge selectedCount={selectedCards.length} candidate={candidate} />

          <Button
            size="sm"
            variant="outline"
            focusableWhenDisabled
            disabled={!canPass}
            onClick={submitPass}
          >
            Pass
          </Button>

          <Button size="sm" focusableWhenDisabled disabled={!canPlay} onClick={submitPlay}>
            Play<span className="sr-only"> cards</span>
          </Button>
        </div>
      </header>

      <HandListbox
        label={handStatus}
        hand={hand}
        selectedKeys={selectedKeys}
        onSelectedKeysChange={setSelectedKeys}
        isDisabled={isDisabled}
      />

      {active && quickPlays.length > 0 ? (
        <QuickPlayStrip plays={quickPlays} onPick={pickQuickPlay} />
      ) : null}

      {passing ? (
        <span className="bg-foreground text-background absolute -top-2 right-3 rounded px-2 py-0.5 text-[10px] font-semibold uppercase shadow">
          Pass
        </span>
      ) : null}
    </section>
  );
}

// The hand's visible label carries the turn and the hand to beat, so the listbox's name tells
// a screen reader or an agent what a play has to do.
function HandStatus({
  active,
  finished,
  top,
  lastPlayer,
}: {
  active: boolean;
  finished: boolean;
  top: Hand | null;
  lastPlayer: Seat | null;
}): JSX.Element {
  const goal =
    top === null
      ? "Lead any hand"
      : `Beat ${handLabel(top)} ${top.cards.map(cardText).join(" ")} (Seat ${lastPlayer})`;

  return (
    <>
      <span>Your hand</span>

      {finished ? null : (
        <>
          <span className="text-muted-foreground">·</span>

          {active ? (
            <span className="text-primary text-xs font-semibold uppercase">Your turn</span>
          ) : (
            <span className="text-muted-foreground text-xs">Waiting</span>
          )}

          <span className="text-muted-foreground">·</span>

          <span className="text-muted-foreground text-xs">{goal}</span>
        </>
      )}
    </>
  );
}

type SelectionBadgeProps = {
  selectedCount: number;
  candidate: Hand | null;
};

function SelectionBadge({ selectedCount, candidate }: SelectionBadgeProps): JSX.Element | null {
  if (selectedCount === 0) {
    return null;
  }

  if (candidate === null) {
    return (
      <span className="bg-destructive/10 text-destructive rounded px-2 py-0.5 text-xs font-semibold">
        Invalid
      </span>
    );
  }

  return (
    <span className="bg-primary/10 text-primary rounded px-2 py-0.5 text-xs font-semibold">
      {handLabel(candidate)}
    </span>
  );
}

type QuickPlayStripProps = {
  plays: ReadonlyArray<Hand>;
  onPick: (play: Hand) => void;
};

function QuickPlayStrip({ plays, onPick }: QuickPlayStripProps): JSX.Element {
  return (
    <div className="border-border flex flex-col gap-1 border-t pt-2">
      <span className="text-muted-foreground text-[10px] font-semibold uppercase">
        Quick select
      </span>

      <ul className="flex flex-col gap-1">
        {plays.map((play) => (
          <QuickPlayRow key={playKey(play)} play={play} onPick={onPick} />
        ))}
      </ul>
    </div>
  );
}

type QuickPlayRowProps = {
  play: Hand;
  onPick: (play: Hand) => void;
};

function QuickPlayRow({ play, onPick }: QuickPlayRowProps): JSX.Element {
  const handleClick = useCallback(() => onPick(play), [onPick, play]);

  // Named from its own text ("Select Quads 4♣ 4♠ 4♦ 4♥"), not an aria-label, so the
  // visible hand label stays part of the accessible name; card faces are visual only.
  return (
    <li>
      <Button
        variant="outline"
        onClick={handleClick}
        className="h-auto w-full justify-start gap-2 rounded px-2 py-0.5 font-normal"
      >
        <span className="sr-only">Select </span>

        <span className="text-muted-foreground w-24 shrink-0 text-xs font-semibold uppercase">
          {handLabel(play)}
        </span>

        <span className="sr-only"> {play.cards.map(cardText).join(" ")}</span>

        <span aria-hidden="true" className="flex flex-wrap gap-1">
          {play.cards.map((c) => (
            <CardFace key={cardKey(c)} card={c} compact />
          ))}
        </span>
      </Button>
    </li>
  );
}

function playKey(play: Hand): string {
  return `${play.type}:${play.cards.map(cardKey).join(",")}`;
}

function playSignature(play: Hand): string {
  const ranks = play.cards
    .map((c) => rankIndex(c.rank))
    .toSorted((a, b) => a - b)
    .join(",");

  return `${play.type}:${ranks}`;
}

function dedupePlays(plays: ReadonlyArray<Hand>): Array<Hand> {
  const seen = new Map<string, Hand>();

  for (const p of plays) {
    const sig = playSignature(p);

    if (!seen.has(sig)) {
      seen.set(sig, p);
    }
  }

  return Array.from(seen.values());
}

const TYPE_ORDER: Record<HandType, number> = {
  single: 0,
  pair: 1,
  triple: 2,
  bomb: 3,
  straight: 4,
  "doubles-straight": 5,
};

function lowestRankIndex(play: Hand): number {
  let min = Infinity;

  for (const c of play.cards) {
    const idx = rankIndex(c.rank);

    if (idx < min) {
      min = idx;
    }
  }

  return min;
}

function sortPlays(plays: ReadonlyArray<Hand>): Array<Hand> {
  return plays.toSorted((a, b) => {
    const typeDiff = TYPE_ORDER[a.type] - TYPE_ORDER[b.type];

    if (typeDiff !== 0) {
      return typeDiff;
    }

    const lenDiff = a.cards.length - b.cards.length;

    if (lenDiff !== 0) {
      return lenDiff;
    }

    return lowestRankIndex(a) - lowestRankIndex(b);
  });
}
