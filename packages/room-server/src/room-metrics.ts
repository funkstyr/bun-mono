import { metrics } from "@opentelemetry/api";
import type { Counter, Histogram, Meter, UpDownCounter } from "@opentelemetry/api";

import type { RoomKindModule, RoomSignal } from "@projects/room-protocol/room-kind";

// OpenTelemetry instruments for one Room. The library only touches
// `@opentelemetry/api`: with no SDK registered every call is a no-op, and the
// app decides where (if anywhere) the data goes. Names follow OTel's dotted
// style; Prometheus sees them as e.g. `room_intents_total`.
const METER_NAME = "@projects/room-server";

export type IntentOutcome = { outcome: "accepted" } | { outcome: "rejected"; reason: string };

type RoomRole = "member" | "spectator";

type Instruments = {
  connections: UpDownCounter;
  joins: Counter;
  intents: Counter;
  intentDuration: Histogram;
  events: Counter;
  gamesStarted: Counter;
  gamesFinished: Counter;
  gameDuration: Histogram;
  gameMoves: Histogram;
};

const instrumentsByMeter = new WeakMap<Meter, Instruments>();

function instrumentsFor(meter: Meter): Instruments {
  const cached = instrumentsByMeter.get(meter);

  if (cached !== undefined) {
    return cached;
  }

  const created: Instruments = {
    connections: meter.createUpDownCounter("room.connections", {
      description: "Open Room WebSocket connections",
      unit: "{connection}",
    }),
    joins: meter.createCounter("room.joins", {
      description: "Connections attached to a Room, by the role they landed in",
      unit: "{connection}",
    }),
    intents: meter.createCounter("room.intents", {
      description: "Member intents handled, by outcome and rejection reason",
      unit: "{intent}",
    }),
    intentDuration: meter.createHistogram("room.intent.duration", {
      description: "Time to handle a Member intent, from receipt to broadcast",
      unit: "ms",
    }),
    events: meter.createCounter("room.events", {
      description: "Durable Room events recorded, by event kind",
      unit: "{event}",
    }),
    gamesStarted: meter.createCounter("room.games.started", {
      description: "Games begun (a game's first move or deal)",
      unit: "{game}",
    }),
    gamesFinished: meter.createCounter("room.games.finished", {
      description: "Games decided, by outcome",
      unit: "{game}",
    }),
    gameDuration: meter.createHistogram("room.game.duration", {
      description: "Time from a game's first move to the move that decided it",
      unit: "s",
      advice: { explicitBucketBoundaries: [5, 10, 20, 30, 60, 120, 300, 600, 1800, 3600] },
    }),
    gameMoves: meter.createHistogram("room.game.moves", {
      description: "Moves in a finished game",
      unit: "{move}",
      advice: { explicitBucketBoundaries: [5, 6, 7, 8, 9, 20, 50, 100] },
    }),
  };

  instrumentsByMeter.set(meter, created);

  return created;
}

export type RoomMetrics = {
  connectionOpened: (role: RoomRole) => void;
  connectionClosed: () => void;
  intentHandled: (intentKind: string, result: IntentOutcome, durationMs: number) => void;
  eventRecorded: (eventKind: string) => void;
  gameSignalled: (signal: RoomSignal) => void;
};

export function defaultRoomMeter(): Meter {
  return metrics.getMeter(METER_NAME);
}

// The instruments, pre-labelled with one Room's kind. Signals of the kind's
// own (beyond the shared game lifecycle) go to its `metrics` hook, if any.
export function roomMetrics(
  meter: Meter,
  kindModule: Pick<RoomKindModule, "kind" | "metrics">,
): RoomMetrics {
  const instruments = instrumentsFor(meter);
  const kindMetrics = kindModule.metrics?.(meter);
  const base = { "room.kind": kindModule.kind };

  return {
    connectionOpened: (role) => {
      instruments.connections.add(1, base);
      instruments.joins.add(1, { ...base, "room.role": role });
    },
    connectionClosed: () => {
      instruments.connections.add(-1, base);
    },
    intentHandled: (intentKind, result, durationMs) => {
      const labels = { ...base, "room.intent.kind": intentKind };

      instruments.intentDuration.record(durationMs, labels);
      instruments.intents.add(
        1,
        result.outcome === "accepted"
          ? { ...labels, "room.intent.outcome": "accepted" }
          : { ...labels, "room.intent.outcome": "rejected", "room.intent.reason": result.reason },
      );
    },
    eventRecorded: (eventKind) => {
      instruments.events.add(1, { ...base, "room.event.kind": eventKind });
    },
    gameSignalled: (signal) => {
      if (signal.kind === "game_started") {
        instruments.gamesStarted.add(1, base);

        return;
      }

      if (signal.kind !== "game_finished") {
        kindMetrics?.(signal, base);

        return;
      }

      const labels = { ...base, "room.game.outcome": signal.outcome };

      instruments.gamesFinished.add(1, labels);
      instruments.gameDuration.record(signal.durationMs / 1000, labels);
      instruments.gameMoves.record(signal.moves, labels);
    },
  };
}
