import type { JSX } from "react";

import type { Seat } from "../engine";
import { SEAT_NAME } from "./seat-utils";

// A color per Seat, so a glance ties a log line to a Seat. Kept in this .tsx:
// the package's Tailwind @source only scans .tsx files.
const SEAT_TINT: Record<Seat, string> = {
  0: "bg-sky-600 text-white",
  1: "bg-amber-500 text-black",
  2: "bg-emerald-600 text-white",
  3: "bg-rose-600 text-white",
};

type SeatBadgeProps = {
  seat: Seat;
  size?: "sm" | "md";
};

// The Seat's initial on its color: decoration beside the Seat's name.
export function SeatBadge({ seat, size = "md" }: SeatBadgeProps): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={[
        "grid shrink-0 place-items-center rounded-full font-bold",
        size === "sm" ? "size-4 text-[0.55rem]" : "size-6 text-[0.7rem]",
        SEAT_TINT[seat],
      ].join(" ")}
    >
      {SEAT_NAME[seat][0]}
    </span>
  );
}
