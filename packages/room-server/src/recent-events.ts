import type { EventEnvelope } from "@projects/room-protocol/envelope";

import { kindOf } from "./room-step";

// The durable events a Room hands a newcomer in its snapshot: the newest
// `perKind` of each kind (chat, the game's, the Room's own), like the log's
// per-kind cap, so a busy game can't push the chat out of a late joiner's
// view. The game's state rides its own snapshot, not these events.
export class RecentEvents {
  private readonly perKind: number;
  private readonly byKind = new Map<string, Array<EventEnvelope>>();

  constructor(perKind: number) {
    this.perKind = perKind;
  }

  record(event: EventEnvelope): void {
    const kind = kindOf(event.kind);
    const window = this.byKind.get(kind) ?? [];

    window.push(event);

    if (window.length > this.perKind) {
      window.shift();
    }

    this.byKind.set(kind, window);
  }

  // Starts over from a replayed log.
  reset(events: ReadonlyArray<EventEnvelope>): void {
    this.byKind.clear();

    for (const event of events) {
      this.record(event);
    }
  }

  // Every kind's window, in log order.
  list(): Array<EventEnvelope> {
    return [...this.byKind.values()].flat().toSorted((a, b) => a.position - b.position);
  }
}
