import type { JSX, ReactNode } from "react";

import { ConnectionBadge } from "@projects/room-client/connection-badge";
import { RoomWaitNotice } from "@projects/room-client/room-wait-notice";
import type { RoomConnection } from "@projects/room-client/use-room-socket";
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import type { Card } from "./engine";
import { PlayLog } from "./play-log";
import { CloseRoomButton } from "./room/close-room-button";
import { ClosedRoom } from "./room/closed-room";
import { GameResult, KingConfetti } from "./room/game-result";
import { roomTributeView } from "./room/room-tribute";
import { RotationNotice } from "./room/rotation-notice";
import { SeatControls } from "./room/seat-controls";
import { HumanSeat } from "./seat/human-seat";
import { OpponentSeat } from "./seat/opponent-seat";
import { TopHand } from "./top-hand";
import { TributePanel } from "./tribute/tribute-panel";
import { TributeReadout } from "./tribute/tribute-readout";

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
  // Shown beside the Table, under the play log (the Room's chat).
  children?: ReactNode;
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
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <header className="flex w-full items-center justify-between">
        <h1 className="text-2xl font-semibold">Royalty — Room</h1>
        <div className="flex items-center gap-3 text-xs">
          {table !== null && table.gameNumber > 0 ? (
            <span className="text-muted-foreground">Game {table.gameNumber}</span>
          ) : null}
          {table?.host === true && closed === null ? (
            <CloseRoomButton onCloseRoom={onCloseRoom} />
          ) : null}

          <ConnectionBadge connection={connection} />
        </div>
      </header>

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
    </div>
  );
}

function TableBody({
  table,
  children,
  ...actions
}: Actions & { table: StateSnapshotPayload }): JSX.Element {
  const { mySeat, myHand } = table;
  const me = mySeat === null ? null : table.seats[mySeat];

  // The tribute replaces the table and your hand, as in solo.
  const tribute = roomTributeView(table);

  return (
    <div className="flex w-full flex-col gap-4 lg:flex-row lg:items-start">
      <div className="flex min-w-0 flex-1 flex-col items-center gap-6">
        <KingConfetti table={table} />

        {table.rotation ? <RotationNotice rotation={table.rotation} /> : null}

        <SeatControls
          table={table}
          onClaim={actions.onClaim}
          onRelease={actions.onRelease}
          onStart={actions.onStart}
        />

        <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
          {table.seats.map((seat) => (
            <div key={seat.seat} className="flex flex-col gap-1">
              <OpponentSeat
                seat={seat.seat}
                cardCount={seat.cardCount}
                active={seat.seat === table.turn}
                finished={seat.finished}
                passing={seat.passed}
                titles={table.titles}
                you={seat.seat === mySeat}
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
        </div>

        {tribute === null ? null : mySeat === null ? (
          <TributeReadout tribute={tribute} />
        ) : (
          <TributePanel
            tribute={tribute}
            humanSeat={mySeat}
            onAsk={actions.onAsk}
            onReturn={actions.onReturn}
          />
        )}

        {table.phase === "waiting" ? (
          <Notice text="Waiting in the lobby. Bots fill any empty Seat once the Game is dealt." />
        ) : null}

        {table.phase === "playing" || table.phase === "between_games" ? (
          <TopHand top={table.top} lastPlayer={table.lastPlayer} viewerSeat={mySeat} />
        ) : null}

        {table.phase === "between_games" ? (
          <div className="flex flex-col items-center gap-2">
            <GameResult table={table} />

            <p className="text-muted-foreground text-sm">Next Game starting…</p>
          </div>
        ) : null}

        {tribute === null &&
        me !== null &&
        me !== undefined &&
        mySeat !== null &&
        myHand !== null ? (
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
          />
        ) : null}
      </div>

      <aside className="flex w-full flex-col gap-4 lg:sticky lg:top-4 lg:w-72 lg:shrink-0">
        <PlayLog log={table.log} humanSeat={mySeat} />

        {children}
      </aside>
    </div>
  );
}

function occupantLabel(occupant: StateSnapshotPayload["seats"][number]["occupant"]): string {
  return occupant.kind === "human" ? "Player" : "Bot";
}

function Notice({ text }: { text: string }): JSX.Element {
  return <p className="text-muted-foreground py-12 text-center text-sm">{text}</p>;
}
