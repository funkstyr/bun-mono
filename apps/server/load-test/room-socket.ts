import { type } from "arktype";

import { stateSnapshotPayload as royaltySnapshot } from "@projects/room-protocol/royalty";
import type { StateSnapshotPayload as RoyaltySnapshot } from "@projects/room-protocol/royalty";
import { stateSnapshotPayload as ticTacToeSnapshot } from "@projects/room-protocol/tictactoe";
import type { StateSnapshotPayload as TicTacToeSnapshot } from "@projects/room-protocol/tictactoe";

import type { Player } from "./http";

// Only the envelope fields the load test reads; the rest pass through.
const frame = type({ kind: "string", payload: "unknown", "replyTo?": "string" });

type Frame = typeof frame.infer;

const rejectedPayload = type({ intentId: "string", reason: "string" });

const leftPayload = type({ userId: "string" });

export type { RoyaltySnapshot, TicTacToeSnapshot };

// A Room kind's state snapshot: its envelope kind and how to read its payload.
export type SnapshotCodec<T> = { kind: string; read: (envelope: Frame) => T };

export const TICTACTOE_SNAPSHOTS: SnapshotCodec<TicTacToeSnapshot> = {
  kind: "tictactoe.state_snapshot",
  read: (envelope) => ticTacToeSnapshot.assert(envelope.payload),
};

export const ROYALTY_SNAPSHOTS: SnapshotCodec<RoyaltySnapshot> = {
  kind: "royalty.state_snapshot",
  read: (envelope) => royaltySnapshot.assert(envelope.payload),
};

// Any intent; the server validates the payload for its kind.
export type Intent = { kind: string; payload: object };

export type Reply = { ok: true } | { ok: false; reason: string };

type Waiter<T> = {
  accept: (value: T) => boolean;
  resolve: (value: T) => void;
  reject: (error: Error) => void;
};

const DEFAULT_TIMEOUT_MS = 10_000;

// One player's (or spectator's) WebSocket into a Room of one kind. Keeps the
// latest state snapshot and lets the caller await a snapshot or a reply.
export class RoomSocket<T> {
  latest: T | null = null;

  private readonly snapshotWaiters = new Set<Waiter<T>>();
  private readonly listeners = new Set<(snap: T) => void>();
  private readonly replyWaiters = new Map<string, Waiter<Reply>>();

  private readonly ws: WebSocket;
  private readonly userId: string | null;
  private readonly codec: SnapshotCodec<T>;
  // Set while this socket's own `room.leave` awaits its member_left.
  private leaveIntentId: string | null = null;

  private constructor(ws: WebSocket, userId: string | null, codec: SnapshotCodec<T>) {
    this.ws = ws;
    this.userId = userId;
    this.codec = codec;

    ws.addEventListener("message", (event) => {
      this.receive(String(event.data));
    });

    ws.addEventListener("close", () => {
      this.failAll(new Error("socket closed"));
    });
  }

  // `viewer` null opens a Spectator connection. `origin` must be the server's
  // CORS_ORIGIN: the Room route refuses any other handshake.
  static open<T>(
    url: string,
    origin: string,
    viewer: Player | null,
    codec: SnapshotCodec<T>,
  ): Promise<RoomSocket<T>> {
    const headers =
      viewer === null ? { Origin: origin } : { Origin: origin, Cookie: viewer.cookie };

    const ws = new WebSocket(url, { headers });
    const socket = new RoomSocket(ws, viewer?.id ?? null, codec);

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error("socket open timed out"));
      }, DEFAULT_TIMEOUT_MS);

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
  send(intent: Intent): Promise<Reply> {
    const intentId = crypto.randomUUID();
    const reply = this.wait(this.replyWaiters, intentId, () => true, "reply");

    this.ws.send(JSON.stringify({ ...intent, intentId }));

    return reply;
  }

  // For kinds whose accepted intents carry no reply (Royalty): accepted once a
  // later snapshot shows `applied`, refused on the server's rejection.
  sendUntil(intent: Intent, applied: (snap: T) => boolean): Promise<Reply> {
    const intentId = crypto.randomUUID();
    const rejected = this.wait(this.replyWaiters, intentId, () => true, "reply");

    const accepted = this.wait(this.snapshotWaiters, null, applied, "snapshot").then((): Reply => ({
      ok: true,
    }));

    // The loser of the race times out on its own; it must not surface.
    rejected.catch(ignore);
    accepted.catch(ignore);

    this.ws.send(JSON.stringify({ ...intent, intentId }));

    return Promise.race([rejected, accepted]);
  }

  // Resolves with the first snapshot (the current one included) that matches.
  snapshot(accept: (snap: T) => boolean, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
    if (this.latest !== null && accept(this.latest)) {
      return Promise.resolve(this.latest);
    }

    return this.wait(this.snapshotWaiters, null, accept, "snapshot", timeoutMs);
  }

  // Fails every pending snapshot wait now (the table is stopping); the socket
  // stays open so its player can still leave.
  interrupt(): void {
    for (const waiter of this.snapshotWaiters) {
      waiter.reject(new Error("table stopped"));
    }
  }

  // Calls the listener with every snapshot from now on.
  onSnapshot(listener: (snap: T) => void): void {
    this.listeners.add(listener);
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

  private wait<V>(
    waiters: Set<Waiter<V>> | Map<string, Waiter<V>>,
    key: string | null,
    accept: (value: V) => boolean,
    what: string,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  ): Promise<V> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        remove();
        reject(new Error(`${what} timed out`));
      }, timeoutMs);

      const waiter: Waiter<V> = {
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

    if (parsed.kind === this.codec.kind) {
      const snap = this.codec.read(parsed);

      this.latest = snap;

      for (const listener of this.listeners) {
        listener(snap);
      }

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

function ignore(): void {
  // A settled race's other side.
}
