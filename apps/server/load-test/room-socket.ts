import { type } from "arktype";

import { stateSnapshotPayload } from "@projects/room-protocol/tictactoe";
import type {
  MovePayload,
  RematchPayload,
  StateSnapshotPayload,
} from "@projects/room-protocol/tictactoe";

import type { Player } from "./http";

// Only the envelope fields the load test reads; the rest pass through.
const frame = type({ kind: "string", payload: "unknown", "replyTo?": "string" });

const rejectedPayload = type({ intentId: "string", reason: "string" });

const leftPayload = type({ userId: "string" });

export type TicTacToeIntent =
  | { kind: "tictactoe.move"; payload: MovePayload }
  | { kind: "tictactoe.rematch"; payload: RematchPayload };

export type Reply = { ok: true } | { ok: false; reason: string };

type Waiter<T> = {
  accept: (value: T) => boolean;
  resolve: (value: T) => void;
  reject: (error: Error) => void;
};

const TIMEOUT_MS = 10_000;

// One player's (or spectator's) WebSocket into a tic-tac-toe Room. Keeps the
// latest state snapshot and lets the caller await a snapshot or a reply.
export class RoomSocket {
  latest: StateSnapshotPayload | null = null;

  private readonly snapshotWaiters = new Set<Waiter<StateSnapshotPayload>>();
  private readonly replyWaiters = new Map<string, Waiter<Reply>>();

  private readonly ws: WebSocket;
  private readonly userId: string | null;
  // Set while this socket's own `room.leave` awaits its member_left.
  private leaveIntentId: string | null = null;

  private constructor(ws: WebSocket, userId: string | null) {
    this.ws = ws;
    this.userId = userId;

    ws.addEventListener("message", (event) => {
      this.receive(String(event.data));
    });

    ws.addEventListener("close", () => {
      this.failAll(new Error("socket closed"));
    });
  }

  // `viewer` null opens a Spectator connection.
  static open(url: string, viewer: Player | null): Promise<RoomSocket> {
    const ws = new WebSocket(url, viewer === null ? {} : { headers: { Cookie: viewer.cookie } });
    const socket = new RoomSocket(ws, viewer?.id ?? null);

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error("socket open timed out"));
      }, TIMEOUT_MS);

      ws.addEventListener("open", () => {
        clearTimeout(timer);
        resolve(socket);
      });

      ws.addEventListener("error", () => {
        clearTimeout(timer);
        reject(new Error("socket failed to open"));
      });
    });
  }

  // Sends an intent and resolves with the server's verdict on it.
  send(intent: TicTacToeIntent): Promise<Reply> {
    const intentId = crypto.randomUUID();
    const reply = this.wait(this.replyWaiters, intentId, () => true, "reply");

    this.ws.send(JSON.stringify({ ...intent, intentId }));

    return reply;
  }

  // Resolves with the first snapshot (the current one included) that matches.
  snapshot(accept: (snap: StateSnapshotPayload) => boolean): Promise<StateSnapshotPayload> {
    if (this.latest !== null && accept(this.latest)) {
      return Promise.resolve(this.latest);
    }

    return this.wait(this.snapshotWaiters, null, accept, "snapshot");
  }

  // Gives up membership, so the player stays under the Room membership cap.
  // The server answers with this user's member_left (it has no replyTo).
  leave(): Promise<Reply> {
    const intentId = crypto.randomUUID();
    const reply = this.wait(this.replyWaiters, intentId, () => true, "leave");

    this.leaveIntentId = intentId;
    this.ws.send(JSON.stringify({ kind: "room.leave", payload: {}, intentId }));

    return reply;
  }

  close(): void {
    this.ws.close();
  }

  private wait<T>(
    waiters: Set<Waiter<T>> | Map<string, Waiter<T>>,
    key: string | null,
    accept: (value: T) => boolean,
    what: string,
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        remove();
        reject(new Error(`${what} timed out`));
      }, TIMEOUT_MS);

      const waiter: Waiter<T> = {
        accept,
        resolve: (value) => {
          clearTimeout(timer);
          remove();
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          remove();
          reject(error);
        },
      };

      const remove = (): void => {
        if (waiters instanceof Map) {
          waiters.delete(key ?? "");
        } else {
          waiters.delete(waiter);
        }
      };

      if (waiters instanceof Map) {
        waiters.set(key ?? "", waiter);
      } else {
        waiters.add(waiter);
      }
    });
  }

  private receive(raw: string): void {
    const parsed = frame(JSON.parse(raw));

    if (parsed instanceof type.errors) {
      return;
    }

    if (parsed.kind === "tictactoe.state_snapshot") {
      const snap = stateSnapshotPayload.assert(parsed.payload);

      this.latest = snap;

      for (const waiter of this.snapshotWaiters) {
        if (waiter.accept(snap)) {
          waiter.resolve(snap);
        }
      }

      return;
    }

    if (parsed.kind === "room.intent_rejected") {
      const { intentId, reason } = rejectedPayload.assert(parsed.payload);

      this.replyWaiters.get(intentId)?.resolve({ ok: false, reason });

      return;
    }

    if (parsed.kind === "room.member_left" && this.leaveIntentId !== null) {
      const { userId } = leftPayload.assert(parsed.payload);

      if (userId === this.userId) {
        this.replyWaiters.get(this.leaveIntentId)?.resolve({ ok: true });
        this.leaveIntentId = null;
      }

      return;
    }

    if (parsed.replyTo !== undefined) {
      this.replyWaiters.get(parsed.replyTo)?.resolve({ ok: true });
    }
  }

  private failAll(error: Error): void {
    for (const waiter of [...this.snapshotWaiters, ...this.replyWaiters.values()]) {
      waiter.reject(error);
    }
  }
}
