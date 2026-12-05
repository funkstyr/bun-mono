// One Royalty table: 1-4 signed-up players in one Room, bots in the other
// Seats, playing Game after Game until the run ends.
import { chance, jitter } from "./choices";
import type { Rng } from "./choices";
import { createRoom } from "./http";
import type { Player } from "./http";
import { ROYALTY_SNAPSHOTS, RoomSocket } from "./room-socket";
import type { RoyaltySnapshot } from "./room-socket";
import { actionable, chooseAction, illegalIntent, pickStrategy, turnWaitMs } from "./royalty-view";
import type { RoyaltyIntent, Strategy } from "./royalty-view";
import { bump } from "./stats";
import type { LoadStats, RoyaltyCounts } from "./stats";
import { ERROR_BACKOFF_MS, leaveAll, roomUrl, timed } from "./table";
import type { Run } from "./table";

type RoyaltySocket = RoomSocket<RoyaltySnapshot>;

type TablePlayer = { socket: RoyaltySocket; strategy: Strategy };

// Set when one player's loop fails, so the others stop before the Room is left.
type Stop = { stopped: boolean };

// The failure that stopped a table, kept apart from the stopped players' errors.
type TableFailure = { cause: Error | null };

// What leaving a table needs from a socket.
export type LeavingSocket = Pick<RoyaltySocket, "latest" | "sendUntil" | "leave">;

// A person who leaves a Game does so after this many of their own moves (1-5).
const MAX_MOVES_BEFORE_LEAVING = 5;

// Timers can fire a little before Date.now() reaches the deadline.
const DEADLINE_SLACK_MS = 50;

export async function runRoyaltyTable(run: Run, players: ReadonlyArray<Player>): Promise<void> {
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

async function playRoom(run: Run, players: ReadonlyArray<Player>): Promise<void> {
  const { options, stats, rng } = run;
  const [host] = players;

  if (host === undefined) {
    throw new Error("a table needs a player");
  }

  const slug = await createRoom(options.url, host, "royalty");
  const url = roomUrl(options.url, slug);

  stats.roomsOpened += 1;

  const sockets: Array<RoyaltySocket> = [];

  try {
    for (const player of players) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Members join in order, host first
      sockets.push(await RoomSocket.open(url, options.origin, player, ROYALTY_SNAPSHOTS));
    }

    const seated = sockets.map((socket) => ({ socket, strategy: pickStrategy(rng) }));

    if (chance(rng, options.spectate)) {
      sockets.push(await RoomSocket.open(url, options.origin, null, ROYALTY_SNAPSHOTS));
      stats.spectators += 1;
    }

    watchGames(seated[0]?.socket, stats.royalty);

    for (const { socket } of seated) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- each claim takes the next bot Seat
      await expectOk(run, socket, { kind: "royalty.claim_seat", payload: {} }, inTheGame);
    }

    await expectOk(run, seated[0]?.socket, { kind: "royalty.start", payload: {} }, dealing);

    await playTogether(
      seated.map((player) => (stop: Stop) => playSeat(run, player, stop)),
      () => {
        for (const socket of sockets) {
          socket.interrupt();
        }
      },
    );
  } finally {
    // Spectators hold no membership; only the players leave.
    await leaveTable(run, sockets.slice(0, players.length));

    for (const socket of sockets) {
      socket.close();
    }
  }
}

// Runs the players' loops side by side. When one fails, the rest are told to
// stop (and woken from their waits) and all of them settle before the error
// surfaces, so nobody is still playing when the Room is left.
export async function playTogether(
  loops: ReadonlyArray<(stop: Stop) => Promise<void>>,
  interrupt: () => void,
): Promise<void> {
  const stop: Stop = { stopped: false };
  // The failure that stopped the table; the stopped players' own errors
  // ("table stopped") would hide it.
  const failure: TableFailure = { cause: null };

  await Promise.allSettled(
    loops.map(async (loop) => {
      try {
        await loop(stop);
      } catch (error) {
        if (!stop.stopped) {
          failure.cause = error instanceof Error ? error : new Error(String(error));
          stop.stopped = true;
          interrupt();
        }
      }
    }),
  );

  if (failure.cause !== null) {
    throw failure.cause;
  }
}

// Leaves the Room. A held Seat or queue spot is given back to a bot first:
// leaving the Room alone keeps the Seat, and the Game would stall on it.
export async function leaveTable(run: Run, sockets: ReadonlyArray<LeavingSocket>): Promise<void> {
  for (const socket of sockets) {
    const table = socket.latest;

    if (table !== null && (table.mySeat !== null || table.queued === true)) {
      try {
        // oxlint-disable-next-line eslint/no-await-in-loop -- one player at a time
        await expectOk(run, socket, { kind: "royalty.release_seat", payload: {} }, unseated);
      } catch (error) {
        bump(
          run.stats.errors,
          `release: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  await leaveAll(run, sockets);
}

// How long the next wait may take, and whether running out of it means the
// run is over (the wait was cut short by the deadline) rather than a stall.
export function waitPlan(
  now: number,
  deadlineAt: number,
  turnWait: number,
): { timeoutMs: number; endsRun: boolean } {
  const left = deadlineAt - now;

  return left <= turnWait
    ? { timeoutMs: left, endsRun: true }
    : { timeoutMs: turnWait, endsRun: false };
}

// Counts each Game once from one Member's view: the people dealt in, and how
// the people still seated at the end finished.
function watchGames(socket: RoyaltySocket | undefined, counts: RoyaltyCounts): void {
  const dealt = new Set<number>();
  const finished = new Set<number>();

  socket?.onSnapshot((snap) => {
    const humans = snap.seats.filter((s) => s.occupant.kind === "human");

    if (snap.phase === "playing" && !dealt.has(snap.gameNumber)) {
      dealt.add(snap.gameNumber);
      counts.seatsDealt += humans.length;
    }

    if (snap.titles !== null && !finished.has(snap.gameNumber)) {
      finished.add(snap.gameNumber);
      counts.gamesFinished.set(humans.length, (counts.gamesFinished.get(humans.length) ?? 0) + 1);

      for (const { seat } of humans) {
        counts.titles[snap.titles[seat]] += 1;
      }
    }
  });
}

// One person: plays each turn the Table gives them, and asks and returns when
// the Tribute waits on them, until the run ends. Sometimes walks away mid-Game
// and queues for a later one.
async function playSeat(run: Run, player: TablePlayer, stop: Stop): Promise<void> {
  const { rng, options } = run;
  let seen: RoyaltySnapshot | null = null;
  let game = -1;
  let movesThisGame = 0;
  let leaveAfter: number | null = null;

  for (;;) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- each turn waits for the Table to move on
    const snap = await nextSnapshot(run, player.socket, seen);

    if (snap === null || stop.stopped) {
      return;
    }

    seen = snap;

    if (snap.gameNumber !== game) {
      game = snap.gameNumber;
      movesThisGame = 0;
      leaveAfter = leavePoint(rng, options.leave);
    }

    if (!actionable(snap)) {
      continue;
    }

    // oxlint-disable-next-line eslint/no-await-in-loop -- one move at a time
    const wentOut = await takeTurn(run, player, snap, stop);

    // `playTogether` sets it while this loop waits on the turn; TypeScript
    // keeps the narrowing from the check above across the await.
    // oxlint-disable-next-line typescript/no-unnecessary-condition -- set by another loop during the await
    if (stop.stopped) {
      return;
    }

    // Tribute steps aren't moves in a Game; leaving counts only those.
    if (snap.phase !== "playing") {
      continue;
    }

    movesThisGame += 1;

    if (!wentOut && movesThisGame === leaveAfter) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- leave, then queue again
      await leaveGame(run, player.socket);
    }
  }
}

// The next Table after `seen`, or null once the run is over. Any change counts
// as progress, so only a Table that stops moving for a whole turn times out.
async function nextSnapshot(
  run: Run,
  socket: RoyaltySocket,
  seen: RoyaltySnapshot | null,
): Promise<RoyaltySnapshot | null> {
  const now = Date.now();

  if (now >= run.deadline.at) {
    return null;
  }

  const plan = waitPlan(now, run.deadline.at, turnWaitMs(run.options.thinkMs));

  try {
    return await socket.snapshot((snap) => snap !== seen, plan.timeoutMs);
  } catch (error) {
    if (plan.endsRun && Date.now() >= run.deadline.at - DEADLINE_SLACK_MS) {
      return null;
    }

    throw error;
  }
}

// Thinks, maybe tries a move the server must refuse, then plays (or takes
// their Tribute step). True when the move emptied the hand.
async function takeTurn(
  run: Run,
  player: TablePlayer,
  snap: RoyaltySnapshot,
  stop: Stop,
): Promise<boolean> {
  const { rng, stats, options } = run;
  const move = chooseAction(snap, player.strategy);

  if (move === null) {
    throw new Error(`no move on my turn (${snap.phase})`);
  }

  await Bun.sleep(jitter(rng, options.thinkMs));

  if (stop.stopped) {
    return false;
  }

  if (snap.phase === "playing" && chance(rng, options.illegal)) {
    await provokeRejection(run, player.socket, snap);
  }

  const reply = await timed(run, () => player.socket.sendUntil(move, movedOn(snap)));

  if (!reply.ok) {
    bump(stats.unexpectedRejections, reply.reason);
    throw new Error(`move rejected: ${reply.reason}`);
  }

  return countAccepted(stats, move, snap.myHand?.length ?? 0);
}

/**
 * Records an accepted move and says whether it emptied the hand. Tribute steps
 * aren't Human moves: Grafana's `royalty.moves` counts only plays and passes.
 */
export function countAccepted(stats: LoadStats, move: RoyaltyIntent, handSize: number): boolean {
  const { royalty } = stats;

  if (move.kind === "royalty.tribute_ask") {
    royalty.tributeAsks += 1;

    return false;
  }

  if (move.kind === "royalty.tribute_return") {
    royalty.tributeReturns += 1;

    return false;
  }

  stats.movesAccepted += 1;

  if (move.kind === "royalty.play_hand") {
    return move.payload.cards.length === handSize;
  }

  royalty.passes += 1;

  return false;
}

async function provokeRejection(
  run: Run,
  socket: RoyaltySocket,
  snap: RoyaltySnapshot,
): Promise<void> {
  const { intent, expected } = illegalIntent(snap, run.rng);
  const reply = await timed(run, () => socket.sendUntil(intent, movedOn(snap)));

  if (reply.ok) {
    throw new Error(`server accepted a bad move (${expected.join(" or ")})`);
  }

  const known = expected.some((reason) => reason === reply.reason);

  bump(known ? run.stats.expectedRejections : run.stats.unexpectedRejections, reply.reason);
}

// Gives the Seat to a bot mid-Game, then queues for the next deal.
async function leaveGame(run: Run, socket: RoyaltySocket): Promise<void> {
  await expectOk(run, socket, { kind: "royalty.release_seat", payload: {} }, unseated);
  await expectOk(run, socket, { kind: "royalty.claim_seat", payload: {} }, inTheGame);

  run.stats.royalty.leaves += 1;
}

async function expectOk(
  run: Run,
  socket: Pick<RoyaltySocket, "sendUntil"> | undefined,
  intent: { kind: string; payload: object },
  applied: (snap: RoyaltySnapshot) => boolean,
): Promise<void> {
  if (socket === undefined) {
    throw new Error(`no socket for ${intent.kind}`);
  }

  const reply = await timed(run, () => socket.sendUntil(intent, applied));

  if (!reply.ok) {
    bump(run.stats.unexpectedRejections, reply.reason);
    throw new Error(`${intent.kind} rejected: ${reply.reason}`);
  }
}

// What each intent's effect looks like on the sender's next Table.
const inTheGame = (snap: RoyaltySnapshot): boolean => snap.mySeat !== null || snap.queued === true;

const unseated = (snap: RoyaltySnapshot): boolean => snap.mySeat === null && snap.queued !== true;

const dealing = (snap: RoyaltySnapshot): boolean => snap.phase !== "waiting";

// A move landed: the play log grew, or it ended the Game and a new one was
// dealt; or a Tribute step did: an ask's hit or miss joined the attempts, or
// the return moved the Tribute on to the Queen's or to the next deal.
export function movedOn(before: RoyaltySnapshot): (snap: RoyaltySnapshot) => boolean {
  return (snap) =>
    snap.gameNumber !== before.gameNumber ||
    snap.log.length > before.log.length ||
    tributeProgress(snap) !== tributeProgress(before);
}

function tributeProgress({ tribute }: RoyaltySnapshot): string {
  return tribute === undefined || tribute === null
    ? "none"
    : `${tribute.role} ${tribute.step} ${tribute.previousAttempts.length} ${tribute.returnsRemaining}`;
}

// Which of their own moves a person leaves after this Game, or null to stay.
function leavePoint(rng: Rng, probability: number): number | null {
  return chance(rng, probability) ? 1 + Math.floor(rng() * MAX_MOVES_BEFORE_LEAVING) : null;
}
