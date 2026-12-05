import { useCallback, useMemo, useState } from "react";
import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";

import { CardFace } from "../card/card-face";
import { cardKey, cardText, handLabel } from "../card/card-labels";
import { HandListbox } from "../card/hand-listbox";
import { beats, classifyHand, enumerateLegalPlays } from "../engine";
import type { Card, Hand, Seat } from "../engine";
import { playKey, quickPlaysFrom } from "../strategy/quick-plays";
import { playLabel } from "./play-label";
import { SeatBadge } from "./seat-badge";
import { SEAT_NAME } from "./seat-utils";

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
  // Cards (by key) on their way to the Table, named for its view transition.
  flying?: ReadonlySet<string> | undefined;
};

const NO_KEYS: Array<string> = [];

// Pass and Play in a phone's dock: full-height, sharing the row's width.
const DOCK_BUTTON = "@max-[40rem]:h-11 @max-[40rem]:flex-1 @max-[40rem]:text-sm";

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
  flying,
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

  const quickPlays = useMemo(() => quickPlaysFrom(legalPlays), [legalPlays]);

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
        "relative flex w-full flex-col gap-2 rounded-md border p-3 @max-[40rem]:p-2",
        active ? "border-primary bg-primary/5" : "border-border",
        finished ? "opacity-60" : "",
      ].join(" ")}
    >
      {/* In a phone's dock the hand's label is the status line and the Seat needs no name, so the
          header steps aside and Pass/Play drop below the hand, full width, in thumb reach. */}
      <header className="flex items-center justify-between @max-[40rem]:contents">
        <span className="flex items-center gap-1.5 text-sm font-medium @max-[40rem]:hidden">
          <SeatBadge seat={seat} />
          You
          {finished ? <span className="text-muted-foreground ml-2 text-xs">finished</span> : null}
        </span>

        {/* Your turn: Pass/Play rise in (styles.css), the status line's "Your turn" with them. */}
        <div
          className={`flex items-center gap-2 @max-[40rem]:order-last ${active ? "royalty-turn-in" : ""}`}
        >
          <InvalidBadge selectedCount={selectedCards.length} candidate={candidate} />

          <Button
            size="sm"
            variant="outline"
            focusableWhenDisabled
            disabled={!canPass}
            onClick={submitPass}
            className={DOCK_BUTTON}
          >
            Pass
          </Button>

          <Button
            size="sm"
            focusableWhenDisabled
            disabled={!canPlay}
            onClick={submitPlay}
            className={DOCK_BUTTON}
          >
            {playLabel(candidate)}
          </Button>
        </div>
      </header>

      <HandListbox
        label={handStatus}
        hand={hand}
        selectedKeys={selectedKeys}
        onSelectedKeysChange={setSelectedKeys}
        isDisabled={isDisabled}
        fan
        flying={flying}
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
      : `Beat ${handLabel(top)} ${top.cards.map(cardText).join(" ")} (${lastPlayer === null ? "" : SEAT_NAME[lastPlayer]})`;

  return (
    <>
      <span>Your hand</span>

      {finished ? null : (
        <>
          <span className="text-muted-foreground">·</span>

          {active ? (
            <span className="royalty-turn-in text-primary text-xs font-semibold uppercase">
              Your turn
            </span>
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

type InvalidBadgeProps = {
  selectedCount: number;
  candidate: Hand | null;
};

// Flags a selection that makes no Hand. A selection that does, the Play button names.
function InvalidBadge({ selectedCount, candidate }: InvalidBadgeProps): JSX.Element | null {
  if (selectedCount === 0 || candidate !== null) {
    return null;
  }

  return (
    <span className="bg-destructive/10 text-destructive rounded px-2 py-0.5 text-xs font-semibold">
      Invalid
    </span>
  );
}

type QuickPlayStripProps = {
  plays: ReadonlyArray<Hand>;
  onPick: (play: Hand) => void;
};

function QuickPlayStrip({ plays, onPick }: QuickPlayStripProps): JSX.Element {
  return (
    <div className="border-border flex flex-col gap-1 border-t pt-2 @max-[40rem]:border-t-0 @max-[40rem]:pt-0">
      <span className="text-muted-foreground text-[10px] font-semibold uppercase @max-[40rem]:sr-only">
        Quick select
      </span>

      {/* One row that scrolls sideways in a phone's dock, so the dock keeps its height. Relative,
          so the buttons' visually hidden text is the row's to scroll, not the page's. */}
      <ul className="flex flex-col gap-1 @max-[40rem]:relative @max-[40rem]:flex-row @max-[40rem]:overflow-x-auto">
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
    <li className="shrink-0">
      <Button
        variant="outline"
        onClick={handleClick}
        className="h-auto w-full justify-start gap-2 rounded px-2 py-0.5 font-normal @max-[40rem]:w-auto"
      >
        <span className="sr-only">Select </span>

        <span className="text-muted-foreground w-24 shrink-0 text-xs font-semibold uppercase @max-[40rem]:w-auto">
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
