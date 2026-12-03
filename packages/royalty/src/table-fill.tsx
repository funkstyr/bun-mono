import type { JSX } from "react";

type TableFillProps = { humanSeats: number; queued: number };

const SEATS = [0, 1, 2, 3] as const;

// How full a Royalty table is, for Open games: four seat icons, shaded for
// each human Player (bots fill the rest), and how many are queued.
export function TableFill({ humanSeats, queued }: TableFillProps): JSX.Element {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="sr-only">{`${humanSeats} of 4 Seats taken`}</span>

      <span aria-hidden="true" className="inline-flex gap-0.5">
        {SEATS.map((seat) => (
          <span
            key={seat}
            data-seat={seat < humanSeats ? "taken" : "open"}
            className={
              seat < humanSeats
                ? "bg-foreground size-2.5 rounded-full"
                : "border-muted-foreground size-2.5 rounded-full border"
            }
          />
        ))}
      </span>

      {queued > 0 ? <span className="text-muted-foreground text-xs">{queued} waiting</span> : null}
    </span>
  );
}
