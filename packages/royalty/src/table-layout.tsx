import type { JSX, ReactNode } from "react";

// Below 640px of game-area width (a container query on the frame, so both hosts behave alike)
// the Table is a phone's first screen: under the 61px game header and the frame's 0.5rem top
// padding, the strip, the Table and the dock fill exactly the rest of the dynamic viewport.
const PHONE_STAGE =
  "@max-[40rem]:min-h-[calc(100dvh-61px-0.5rem)] @max-[40rem]:items-stretch @max-[40rem]:gap-3";

// A short landscape screen (a phone on its side) splits in two: the Table left, the dock right.
const LANDSCAPE_STAGE =
  "landscape-phone:grid landscape-phone:grid-cols-2 landscape-phone:items-start landscape-phone:gap-4";

// Wider than a phone, a column wrapper is `contents`, so the Table keeps today's single column.
const LANDSCAPE_COLUMN =
  "contents landscape-phone:flex landscape-phone:min-w-0 landscape-phone:flex-col landscape-phone:items-center landscape-phone:gap-4";

// The dock on a phone: pinned to the bottom of the screen, the hand and Pass/Play in thumb reach.
const PHONE_DOCK = [
  "@max-[40rem]:bg-background @max-[40rem]:sticky @max-[40rem]:bottom-0 @max-[40rem]:z-10",
  "@max-[40rem]:flex @max-[40rem]:flex-col @max-[40rem]:gap-2",
  "@max-[40rem]:pb-[max(0.25rem,env(safe-area-inset-bottom))]",
].join(" ");

// The page around a Royalty Table, solo and in a Room: its padding, and the container the
// phone layout queries. Below 640px of game area there's no bottom padding: the stage already
// fills the screen and the dock carries the safe-area inset, so padding would scroll the strip
// under the header.
export function TableFrame({ children }: { children: ReactNode }): JSX.Element {
  return (
    <div className="@container w-full">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-4 pb-8 sm:pt-6 @max-[40rem]:gap-4 @max-[40rem]:px-2 @max-[40rem]:pt-2 @max-[40rem]:pb-0">
        {children}
      </div>
    </div>
  );
}

type Slot = { children: ReactNode };

// The Royalty Table's arrangement, composed as
// `<TableLayout><TableStage><TableColumn/><TableDock/></TableStage><TableAside/></TableLayout>`.
// Wide, one column (strip, Table, your Seat) beside the play log. Below 640px of game area, the
// strip on top, the Table filling the middle and the dock pinned to the bottom. A phone on its
// side, the Table left and the dock right.
export function TableLayout({ children }: Slot): JSX.Element {
  return <div className="flex w-full flex-col gap-4 lg:flex-row lg:items-start">{children}</div>;
}

// The Table and your part of it: on a phone, exactly one screen.
export function TableStage({ children }: Slot): JSX.Element {
  return (
    <div
      data-royalty-table
      className={`flex min-w-0 flex-1 flex-col items-center gap-6 ${PHONE_STAGE} ${LANDSCAPE_STAGE}`}
    >
      {children}
    </div>
  );
}

// The strip of the other Seats, then the middle: the top Hand, the tribute, the results.
export function TableColumn({ children }: Slot): JSX.Element {
  return <div className={LANDSCAPE_COLUMN}>{children}</div>;
}

// The strip of Seats. A seated Player's own Seat is the dock on a phone, so the other three fit one
// row; a Spectator (a Room's, or Watch) sees all four, in two rows of two on a phone on its side.
export function TableStrip({ spectating, children }: Slot & { spectating: boolean }): JSX.Element {
  const phone = spectating
    ? "landscape-phone:grid-cols-2 @max-[40rem]:grid-cols-4"
    : "landscape-phone:grid-cols-3 @max-[40rem]:grid-cols-3";

  return (
    <div className={`grid w-full grid-cols-2 gap-3 sm:grid-cols-4 @max-[40rem]:gap-2 ${phone}`}>
      {children}
    </div>
  );
}

// Above the strip: what the deal did to the Table (a Room's rotation). Wide, it leads the column.
export function TableNotice({ children }: Slot): JSX.Element {
  return <div className="@min-[40rem]:-order-2">{children}</div>;
}

// Your part: your hand with Pass/Play, or a way to sit down (Watch's holds only the ticker). Wider
// than a phone its items join the Table's column (a Room's seat controls lead it, `-order-1`).
export function TableDock({ children }: Slot): JSX.Element {
  return (
    <div data-royalty-dock className={`${LANDSCAPE_COLUMN} ${PHONE_DOCK}`}>
      {children}
    </div>
  );
}

// Beside the Table on a wide screen, under it otherwise: the play log, a Room's chat. Below 640px
// of game area they're in the dock's Log/Chat sheet instead.
export function TableAside({ children }: Slot): JSX.Element {
  return (
    <aside className="flex w-full flex-col gap-4 lg:sticky lg:top-4 lg:w-72 lg:shrink-0 @max-[40rem]:hidden">
      {children}
    </aside>
  );
}
