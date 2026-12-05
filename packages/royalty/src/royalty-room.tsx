import { useMemo } from "react";
import type { JSX, ReactNode } from "react";

import { RoomWaitNotice } from "@projects/room-client/room-wait-notice";
import type { RoomConnection } from "@projects/room-client/use-room-socket";
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import type { Card } from "./engine";
import { LogChatSheet } from "./log-sheet/log-chat-sheet";
import type { RoyaltyChat } from "./log-sheet/log-chat-sheet";
import type { MotionNames } from "./motion/play-motion";
import { roomMoment } from "./motion/table-moments";
import type { TributeNames } from "./motion/tribute-motion";
import { usePlayMotion } from "./motion/use-play-motion";
import { useTributeMotion } from "./motion/use-tribute-motion";
import { PlayLog } from "./play-log";
import { ClosedRoom } from "./room/closed-room";
import { RoomHeader } from "./room/room-header";
import { RoomResults } from "./room/room-results";
import { roomTributeView } from "./room/room-tribute";
import { RotationNotice } from "./room/rotation-notice";
import { SeatControls } from "./room/seat-controls";
import { HumanSeat } from "./seat/human-seat";
import { OpponentSeat } from "./seat/opponent-seat";
import {
  TableAside,
  TableColumn,
  TableDock,
  TableFrame,
  TableLayout,
  TableNotice,
  TableStage,
  TableStrip,
} from "./table-layout";
import { TopHand } from "./top-hand";
import { tributeSeatRole } from "./tribute/tribute-bundle";
import type { ShownTribute } from "./tribute/tribute-bundle";
import { TributeDock } from "./tribute/tribute-dock";
import { TributePanel } from "./tribute/tribute-panel";
import { useVibrationCues } from "./vibrate/use-vibration-cues";
import { useVibratePref } from "./vibrate/vibrate-pref";
import { roomTurnMoment } from "./vibrate/vibration-cue";

export type { RoyaltyChat };

type RoyaltyRoomProps = {
  // The latest Table the Room sent this viewer, or null before the first one.
  table: StateSnapshotPayload | null;
  connection: RoomConnection;
  onClaim: () => void;
  onRelease: () => void;
  onStart: () => void;
  onPlay: (cards: ReadonlyArray<Card>) => void;
  onPass: () => void;
  // Tribute, between Games: ask for one card, or return cards.
  onAsk: (card: Card) => void;
  onReturn: (cards: ReadonlyArray<Card>) => void;
  // The host ends the Room for everyone.
  onCloseRoom: () => void;
  // Once it is closed: the host opens the next Room; anyone follows them.
  onPlayAgain?: () => void;
  // Play again is on its way: its button waits.
  playAgainPending?: boolean;
  onJoinNextRoom?: (slug: string) => void;
  // The Room's chat, where it has one: beside the Table under the play log, or on a phone in the
  // Log/Chat sheet.
  chat?: RoyaltyChat | undefined;
};

type Actions = Omit<
  RoyaltyRoomProps,
  "table" | "connection" | "onCloseRoom" | "onPlayAgain" | "playAgainPending" | "onJoinNextRoom"
>;

// Multiplayer Royalty, rendered from the server's Table. Dumb by design: the
// app owns the socket and passes each `royalty.state_snapshot` in, and every
// action goes back to the server, which checks it against the rules. Bots
// hold every Seat no Player has taken.
export function RoyaltyRoom({
  table,
  connection,
  onCloseRoom,
  onPlayAgain,
  playAgainPending = false,
  onJoinNextRoom,
  ...actions
}: RoyaltyRoomProps): JSX.Element {
  const closed = table?.closed ?? null;

  return (
    <>
      <RoomHeader
        table={table}
        connection={connection}
        onRelease={actions.onRelease}
        onCloseRoom={onCloseRoom}
      />

      <TableFrame>
        {table === null ? (
          <RoomWaitNotice connection={connection} waiting="Connecting to the table…" />
        ) : null}

        {table !== null && closed !== null ? (
          <ClosedRoom
            summary={closed}
            host={table.host === true}
            nextRoom={table.nextRoom ?? null}
            onPlayAgain={onPlayAgain}
            playAgainPending={playAgainPending}
            onJoinNextRoom={onJoinNextRoom}
          />
        ) : null}

        {table !== null && closed === null ? <TableBody table={table} {...actions} /> : null}
      </TableFrame>
    </>
  );
}

function TableBody({
  table: latest,
  chat,
  ...actions
}: Actions & { table: StateSnapshotPayload }): JSX.Element {
  // The Table as drawn: a play lands a frame later, inside its view transition.
  const { shown: played, names } = usePlayMotion(latest, roomMoment, latest.mySeat);

  // And a Tribute hit a frame later too, inside its own.
  const { shown: table, names: hit } = useTributeMotion(played, roomTributeView, played.mySeat);

  // Vibrate (when on) follows the latest Table, not the one drawn.
  const { vibrate } = useVibratePref();

  useVibrationCues(roomTurnMoment(latest), latest.mySeat, vibrate);

  const { mySeat } = table;

  // The tribute takes the Table's middle; your hand stays in the dock, as in solo.
  const tribute = useMemo(() => roomTributeView(table), [table]);

  return (
    <TableLayout>
      <TableStage>
        <TableColumn>
          {table.rotation ? (
            <TableNotice>
              <RotationNotice rotation={table.rotation} />
            </TableNotice>
          ) : null}

          <SeatStrip table={table} names={names} tribute={tribute} hit={hit} />

          {tribute === null ? null : (
            <TributePanel tribute={tribute} humanSeat={mySeat} onAsk={actions.onAsk} />
          )}

          {table.phase === "waiting" ? (
            <Notice text="Waiting in the lobby. Bots fill any empty Seat once the Game is dealt." />
          ) : null}

          {table.phase === "playing" || table.phase === "between_games" ? (
            <TopHand
              top={table.top}
              lastPlayer={table.lastPlayer}
              viewerSeat={mySeat}
              namedCards={names.topCards}
              namedRow={names.topRow}
            />
          ) : null}

          <RoomResults key={table.gameNumber} table={table} />
        </TableColumn>

        <TableDock>
          <LogChatSheet log={table.log} humanSeat={mySeat} chat={chat} />

          {/* Wide, the seat controls lead the Table, as they did before the phone's dock. */}
          <div className="@min-[40rem]:-order-1">
            <SeatControls
              table={table}
              onClaim={actions.onClaim}
              onRelease={actions.onRelease}
              onStart={actions.onStart}
            />
          </div>

          <YourHand table={table} tribute={tribute} names={names} hit={hit} {...actions} />
        </TableDock>
      </TableStage>

      <TableAside>
        <PlayLog log={table.log} humanSeat={mySeat} />

        {chat ? <RoomChat panel={chat.panel} /> : null}
      </TableAside>
    </TableLayout>
  );
}

type YourHandProps = Pick<Actions, "onPlay" | "onPass" | "onAsk" | "onReturn"> & {
  table: StateSnapshotPayload;
  tribute: ShownTribute | null;
  names: MotionNames;
  hit: TributeNames;
};

// A seated Player's hand in the dock: in a tribute, the next Game's cards (and the asker's picker
// or the return); otherwise the hand to play from, with Pass/Play.
function YourHand({ table, tribute, names, hit, ...actions }: YourHandProps): JSX.Element | null {
  const { mySeat, myHand } = table;
  const me = mySeat === null ? undefined : table.seats[mySeat];

  if (mySeat === null || myHand === null || me === undefined) {
    return null;
  }

  if (tribute !== null) {
    return (
      <TributeDock
        tribute={tribute}
        seat={mySeat}
        hand={myHand}
        flyingCard={hit.fanCard}
        onAsk={actions.onAsk}
        onReturn={actions.onReturn}
      />
    );
  }

  return (
    <HumanSeat
      seat={mySeat}
      hand={myHand}
      active={table.phase === "playing" && table.turn === mySeat}
      top={table.top}
      lastPlayer={table.lastPlayer}
      finished={me.finished}
      passing={me.passed}
      onPlay={actions.onPlay}
      onPass={actions.onPass}
      flying={names.fanCards}
    />
  );
}

// Every Seat at the Table. On a phone a seated Player's own Seat leaves the strip (it's the dock),
// so the others fit one row: three beside you, all four for a Spectator. A phone on its side
// has half the width for the strip: three beside you, two rows of two for a Spectator.
function SeatStrip({
  table,
  names,
  tribute,
  hit,
}: {
  table: StateSnapshotPayload;
  names: MotionNames;
  tribute: ShownTribute | null;
  hit: TributeNames;
}): JSX.Element {
  const { mySeat } = table;

  return (
    <TableStrip spectating={mySeat === null}>
      {table.seats.map((seat) => (
        <div
          key={seat.seat}
          className={[
            "flex min-w-0 flex-col gap-1",
            seat.seat === mySeat ? "landscape-phone:hidden @max-[40rem]:hidden" : "",
          ].join(" ")}
        >
          <OpponentSeat
            seat={seat.seat}
            cardCount={seat.cardCount}
            active={seat.seat === table.turn}
            finished={seat.finished}
            passing={seat.passed}
            titles={table.titles}
            you={seat.seat === mySeat}
            named={names.seatStack === seat.seat}
            tribute={tributeSeatRole(tribute, seat.seat)}
            hitCard={hit.seatCard?.seat === seat.seat ? hit.seatCard.card : null}
          />
          {seat.seat === mySeat ? null : (
            <span className="text-muted-foreground text-center text-xs">
              {occupantLabel(seat.occupant)}
            </span>
          )}

          {(seat.protectedGames ?? 0) > 0 ? (
            <span className="text-center text-xs font-medium">Safe this Game</span>
          ) : null}
        </div>
      ))}
    </TableStrip>
  );
}

// The Room's chat beside the Table: a fixed-height box whose timeline scrolls.
function RoomChat({ panel }: { panel: ReactNode }): JSX.Element {
  return (
    <section aria-label="Room chat" className="flex h-80 flex-col rounded-lg border">
      <h2 className="border-b px-4 py-2 text-sm font-medium">Chat</h2>

      {panel}
    </section>
  );
}

function occupantLabel(occupant: StateSnapshotPayload["seats"][number]["occupant"]): string {
  return occupant.kind === "human" ? "Player" : "Bot";
}

function Notice({ text }: { text: string }): JSX.Element {
  return <p className="text-muted-foreground py-12 text-center text-sm">{text}</p>;
}
