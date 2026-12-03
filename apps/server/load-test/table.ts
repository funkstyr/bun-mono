import { canMove, canRematch } from "@projects/tic-tac-toe/room-turn";

import {
  abandonPoint,
  chance,
  emptyCell,
  jitter,
  movesOn,
  occupiedCell,
  outcomeOf,
} from "./choices";
import type { Outcome, Rng } from "./choices";
import { createRoom } from "./http";
import type { Player } from "./http";
import type { LoadOptions } from "./options";
import { RoomSocket, TICTACTOE_SNAPSHOTS } from "./room-socket";
import type { Reply, TicTacToeSnapshot } from "./room-socket";
import { bump } from "./stats";
import type { LoadStats } from "./stats";

export type Run = {
  options: LoadOptions;
  stats: LoadStats;
  rng: Rng;
  // Mutable so Ctrl-C can end the run early.
  deadline: { at: number };
};

export const ERROR_BACKOFF_MS = 500;

type TicTacToeSocket = RoomSocket<TicTacToeSnapshot>;

export function roomUrl(base: string, slug: string): string {
  return `${base.replace(/^http/, "ws")}/ws/room/${slug}`;
}

// One table: two players opening Room after Room until the run ends.
export async function runTable(run: Run, players: readonly [Player, Player]): Promise<void> {
  while (Date.now() < run.deadline.at) {
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop -- a table plays one Room at a time
      await playRoom(run, players);
    } catch (error) {
      bump(run.stats.errors, error instanceof Error ? error.message : String(error));
      // oxlint-disable-next-line eslint/no-await-in-loop -- back off before retrying
      await Bun.sleep(ERROR_BACKOFF_MS);
    }
  }
}

async function playRoom(run: Run, [host, guest]: readonly [Player, Player]): Promise<void> {
  const { options, stats, rng } = run;
  const slug = await createRoom(options.url, host, "tictactoe");
  const url = roomUrl(options.url, slug);

  stats.roomsOpened += 1;

  const sockets: Array<TicTacToeSocket> = [];

  try {
    sockets.push(
      await RoomSocket.open(url, options.origin, host, TICTACTOE_SNAPSHOTS),
      await RoomSocket.open(url, options.origin, guest, TICTACTOE_SNAPSHOTS),
    );

    if (chance(rng, options.spectate)) {
      sockets.push(await RoomSocket.open(url, options.origin, null, TICTACTOE_SNAPSHOTS));
      stats.spectators += 1;
    }

    const seats = sockets.slice(0, 2);

    await Promise.all(seats.map((s) => s.snapshot(() => true)));

    for (;;) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- games in a Room are sequential
      const outcome = await playGame(run, seats);

      if (outcome === null) {
        stats.gamesAbandoned += 1;

        return;
      }

      stats.outcomes[outcome] += 1;

      if (Date.now() >= run.deadline.at || !chance(rng, options.rematch)) {
        return;
      }

      // oxlint-disable-next-line eslint/no-await-in-loop -- games in a Room are sequential
      await rematch(run, seats);
    }
  } finally {
    await leaveAll(run, sockets.slice(0, 2));

    for (const socket of sockets) {
      socket.close();
    }
  }
}

// Players leave when done, as the UI's Leave does; without it every host hits
// the Room membership cap after a handful of Rooms (sockets closing isn't leaving).
export async function leaveAll<T>(
  run: Run,
  seats: ReadonlyArray<Pick<RoomSocket<T>, "leave">>,
): Promise<void> {
  for (const seat of seats) {
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one member_left at a time
      const reply = await seat.leave();

      if (!reply.ok) {
        bump(run.stats.unexpectedRejections, reply.reason);
      }
    } catch (error) {
      bump(run.stats.errors, `leave: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

// Plays the Room's current game to the end; null if it was abandoned.
async function playGame(run: Run, seats: ReadonlyArray<TicTacToeSocket>): Promise<Outcome | null> {
  const quitAt = abandonPoint(run.rng, run.options.abandon);

  for (;;) {
    const snap = seats[0]?.latest;

    if (snap === null || snap === undefined) {
      throw new Error("no snapshot");
    }

    const outcome = outcomeOf(snap);

    if (outcome !== null) {
      return outcome;
    }

    if (movesOn(snap.board) === quitAt) {
      return null;
    }

    // oxlint-disable-next-line eslint/no-await-in-loop -- each move waits for the last
    await playTurn(run, seats, snap);
  }
}

async function playTurn(
  run: Run,
  seats: ReadonlyArray<TicTacToeSocket>,
  snap: TicTacToeSnapshot,
): Promise<void> {
  const { rng, stats, options } = run;
  const mover = seats.find((s) => s.latest !== null && canMove(s.latest));
  const waiting = seats.find((s) => s !== mover);
  const cell = emptyCell(rng, snap.board);

  if (mover === undefined || waiting === undefined || cell === null) {
    throw new Error("no one can move");
  }

  await Bun.sleep(jitter(rng, options.thinkMs));

  if (chance(rng, options.illegal)) {
    await provokeRejection(run, { mover, waiting, freeCell: cell }, snap);
  }

  const reply = await timed(run, () => mover.send({ kind: "tictactoe.move", payload: { cell } }));

  if (!reply.ok) {
    bump(stats.unexpectedRejections, reply.reason);
    throw new Error(`move rejected: ${reply.reason}`);
  }

  stats.movesAccepted += 1;

  const next = movesOn(snap.board) + 1;

  await Promise.all(
    seats.map((s) =>
      s.snapshot((n) => n.gameNumber === snap.gameNumber && movesOn(n.board) === next),
    ),
  );
}

// Sends a move the server must refuse: the waiting player moving out of turn,
// or the mover playing onto a taken cell. `freeCell` is any empty cell.
async function provokeRejection(
  run: Run,
  turn: { mover: TicTacToeSocket; waiting: TicTacToeSocket; freeCell: number },
  snap: TicTacToeSnapshot,
): Promise<void> {
  const taken = occupiedCell(run.rng, snap.board);
  const outOfTurn = taken === null || chance(run.rng, 0.5);
  const socket = outOfTurn ? turn.waiting : turn.mover;
  const cell = outOfTurn ? turn.freeCell : (taken ?? turn.freeCell);
  const expected = outOfTurn ? "not_your_turn" : "illegal_move";

  const reply = await timed(run, () => socket.send({ kind: "tictactoe.move", payload: { cell } }));

  if (reply.ok) {
    throw new Error(`server accepted a bad move (${expected})`);
  }

  const bucket =
    reply.reason === expected ? run.stats.expectedRejections : run.stats.unexpectedRejections;

  bump(bucket, reply.reason);
}

async function rematch(run: Run, seats: ReadonlyArray<TicTacToeSocket>): Promise<void> {
  const asker = seats.find((s) => s.latest !== null && canRematch(s.latest));
  const gameNumber = seats[0]?.latest?.gameNumber;

  if (asker === undefined || gameNumber === undefined) {
    throw new Error("no one can rematch");
  }

  const reply = await timed(run, () => asker.send({ kind: "tictactoe.rematch", payload: {} }));

  if (!reply.ok) {
    bump(run.stats.unexpectedRejections, reply.reason);
    throw new Error(`rematch rejected: ${reply.reason}`);
  }

  run.stats.rematches += 1;

  await Promise.all(seats.map((s) => s.snapshot((n) => n.gameNumber === gameNumber + 1)));
}

// Sends an intent and records its round trip under accepted or rejected.
export async function timed(run: Run, send: () => Promise<Reply>): Promise<Reply> {
  const start = performance.now();
  const reply = await send();
  const elapsed = performance.now() - start;

  (reply.ok ? run.stats.acceptedLatencyMs : run.stats.rejectedLatencyMs).push(elapsed);

  return reply;
}
