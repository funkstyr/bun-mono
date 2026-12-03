import type { RoomSignal } from "@projects/room-protocol/room-kind";
import { archivePath } from "@projects/room-server/royalty-archive";
import type { GameArchive } from "@projects/room-server/royalty-archive";
import { isRoyaltySignal } from "@projects/room-server/royalty-signals";
import type { RoyaltySignal } from "@projects/room-server/royalty-signals";

import type { LogFields } from "./log";

// Royalty play analytics, written after a step commits. Analytics Engine gets
// one data point per human move and per Seat at a Game's start, vacate and
// end; R2 gets one archive per finished Game. Nothing here can stop play: a
// failed write is logged and dropped.
//
// Data point layout (dataset `royalty_play`, schema "v1"; queries rely on it):
//   index1  Room slug
//   blob1   type: move | seat_dealt | seat_vacated | seat_result
//   blob2   playerId ("" for bots)
//   blob3   action (move) or title (seat_result)
//   blob4   handType ("" on a pass)
//   blob5   phase: lead | beat
//   blob6   occupant: human | bot
//   blob7   strategy (bots)
//   blob8   schema version "v1"
//   blob9   finishedBy (seat_result)
//   double1 seat              double6  moveIndex
//   double2 cardCount         double7  humanSeats
//   double3 cardsLeft(After)  double8  moves
//   double4 decisionMs        double9  passes
//   double5 gameNumber        double10 durationMs

const SCHEMA_VERSION = "v1";

// The slices of the Analytics Engine and R2 bindings this writer uses.
export type AnalyticsSinks = {
  analytics: Pick<AnalyticsEngineDataset, "writeDataPoint">;
  archive: { put: (key: string, body: string, options: R2PutOptions) => Promise<R2Object | null> };
  log: (event: string, fields: LogFields) => void;
};

type Row = {
  type: string;
  playerId?: string | null;
  actionOrTitle?: string;
  handType?: string | null;
  phase?: string;
  occupant?: string;
  strategy?: string | null;
  finishedBy?: string;
  seat: number;
  cardCount?: number;
  cardsLeft?: number;
  decisionMs?: number;
  gameNumber: number;
  moveIndex?: number;
  humanSeats?: number;
  moves?: number;
  passes?: number;
  durationMs?: number;
};

function rowFor(signal: RoyaltySignal): Row | null {
  switch (signal.kind) {
    case "royalty.move":
      return {
        type: "move",
        playerId: signal.playerId,
        actionOrTitle: signal.action,
        handType: signal.handType,
        phase: signal.phase,
        occupant: "human",
        seat: signal.seat,
        cardCount: signal.cardCount,
        cardsLeft: signal.cardsLeftAfter,
        decisionMs: signal.decisionMs,
        gameNumber: signal.gameNumber,
        moveIndex: signal.moveIndex,
        humanSeats: signal.humanSeats,
      };
    case "royalty.seat_dealt":
      return {
        type: "seat_dealt",
        playerId: signal.playerId,
        occupant: "human",
        seat: signal.seat,
        gameNumber: signal.gameNumber,
        humanSeats: signal.humanSeats,
      };
    case "royalty.seat_vacated":
      return {
        type: "seat_vacated",
        playerId: signal.playerId,
        occupant: "human",
        seat: signal.seat,
        cardsLeft: signal.cardsLeft,
        gameNumber: signal.gameNumber,
        moveIndex: signal.moveIndex,
      };
    case "royalty.seat_result":
      return {
        type: "seat_result",
        playerId: signal.playerId,
        actionOrTitle: signal.title,
        occupant: signal.occupant,
        strategy: signal.strategy,
        finishedBy: signal.finishedBy,
        seat: signal.seat,
        gameNumber: signal.gameNumber,
        humanSeats: signal.humanSeats,
        moves: signal.moves,
        passes: signal.passes,
        durationMs: signal.durationMs,
      };
    default:
      return null;
  }
}

export function dataPointFor(signal: RoomSignal, slug: string): AnalyticsEngineDataPoint | null {
  const row = isRoyaltySignal(signal) ? rowFor(signal) : null;

  if (row === null) {
    return null;
  }

  return {
    indexes: [slug],
    blobs: [
      row.type,
      row.playerId ?? "",
      row.actionOrTitle ?? "",
      row.handType ?? "",
      row.phase ?? "",
      row.occupant ?? "",
      row.strategy ?? "",
      SCHEMA_VERSION,
      row.finishedBy ?? "",
    ],
    doubles: [
      row.seat,
      row.cardCount ?? 0,
      row.cardsLeft ?? 0,
      row.decisionMs ?? 0,
      row.gameNumber,
      row.moveIndex ?? 0,
      row.humanSeats ?? 0,
      row.moves ?? 0,
      row.passes ?? 0,
      row.durationMs ?? 0,
    ],
  };
}

// The archive's R2 key: the shared `archivePath` layout under `royalty/v1/`,
// so the bucket can hold other games and later versions beside it. Syncing
// that prefix down gives the folder `bun analytics:royalty-games` reads.
export function archiveKeyFor(slug: string, archive: GameArchive): string {
  return `royalty/${SCHEMA_VERSION}/${archivePath(slug, archive)}`;
}

export async function writeSignals(
  signals: ReadonlyArray<RoomSignal>,
  slug: string,
  sinks: AnalyticsSinks,
): Promise<void> {
  for (const signal of signals) {
    if (isRoyaltySignal(signal) && signal.kind === "royalty.game_archived") {
      // eslint-disable-next-line no-await-in-loop -- at most one archive per step
      await putArchive(signal.archive, slug, sinks);

      continue;
    }

    const point = dataPointFor(signal, slug);

    if (point === null) {
      continue;
    }

    try {
      sinks.analytics.writeDataPoint(point);
    } catch (error) {
      sinks.log("analytics_write_failed", { slug, kind: signal.kind, error: String(error) });
    }
  }
}

async function putArchive(
  archive: GameArchive,
  slug: string,
  sinks: AnalyticsSinks,
): Promise<void> {
  const key = archiveKeyFor(slug, archive);

  try {
    await sinks.archive.put(key, JSON.stringify({ slug, ...archive }), {
      httpMetadata: { contentType: "application/json" },
      customMetadata: { slug, gameNumber: String(archive.gameNumber) },
    });
  } catch (error) {
    sinks.log("archive_write_failed", { slug, key, error: String(error) });
  }
}
