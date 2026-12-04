import type { EventEnvelope } from "@projects/room-protocol/envelope";
import type {
  IntentPolicy,
  KindReducer,
  RoomKind,
  RoomKindModule,
} from "@projects/room-protocol/room-kind";

// A Room's state when it takes more than one kind of intent: the Room's own
// kind's state, and each companion kind's (chat's, in a Royalty Room).
// Companion states are opaque here: only their own reducer reads them.
export type DispatchedState<TState> = {
  readonly own: TState;
  readonly companions: ReadonlyMap<RoomKind, unknown>;
};

// The kind an intent or event belongs to: its name up to the first dot
// (`chat.send_message` → `chat`). `room.*` belongs to the host.
function kindOf(name: string): string {
  const dot = name.indexOf(".");

  return dot === -1 ? name : name.slice(0, dot);
}

// Joins the kinds' throttles: every kind's send budgets side by side (chat's
// beside Royalty's), and the one debounced event. One intent in two budgets,
// or two kinds each debouncing, is a wiring mistake, caught when the Room's
// module is built rather than by a silently dropped limit.
function mergePolicies(modules: ReadonlyArray<RoomKindModule>): IntentPolicy | undefined {
  const policies = modules.flatMap((m) => (m.intentPolicy === undefined ? [] : [m.intentPolicy]));

  if (policies.length === 0) {
    return undefined;
  }

  const rateLimits = policies.flatMap((p) => p.rateLimits ?? []);
  const limitedKinds = rateLimits.flatMap((l) => l.intentKinds);
  const twice = limitedKinds.find((kind, i) => limitedKinds.indexOf(kind) !== i);

  if (twice !== undefined) {
    throw new Error(`Two send budgets in one Room both limit ${twice}`);
  }

  // A budget's reason is also its name (its counters are keyed by it).
  const reasons = rateLimits.map((l) => l.reason);
  const sameReason = reasons.find((reason, i) => reasons.indexOf(reason) !== i);

  if (sameReason !== undefined) {
    throw new Error(`Two send budgets in one Room share the reason ${sameReason}`);
  }

  const debounced = policies.flatMap((p) => (p.debounced === undefined ? [] : [p.debounced]));

  if (debounced.length > 1) {
    throw new Error("Two Room kinds in one Room set intentPolicy.debounced");
  }

  return {
    ...(rateLimits.length > 0 && { rateLimits }),
    ...(debounced[0] && { debounced: debounced[0] }),
  };
}

// One Room module from the Room's own kind (`primary`) and the kinds whose
// intents it also takes (`companions`: chat inside a Royalty Room). Each
// intent goes to the reducer of the kind its name starts with; an intent of
// any other kind is refused as `unknown_intent_kind`. The view, the driver,
// Seats, the Member cap and metrics are the primary kind's; the throttles
// are every kind's. Hosts run the result like any other module, so they
// stay kind-agnostic.
export function dispatchByKind<TState>(
  primary: RoomKindModule<TState>,
  companions: ReadonlyArray<RoomKindModule> = [],
): RoomKindModule<DispatchedState<TState>> {
  const byKind = new Map<string, RoomKindModule>(companions.map((m) => [m.kind, m]));

  const owns = (kind: string): boolean => kind === primary.kind || byKind.has(kind);

  // The events a kind replays: its own and the host's (`room.*`), never
  // another kind's.
  const replayedBy = (kind: string) => (event: EventEnvelope) =>
    kindOf(event.kind) === kind || !owns(kindOf(event.kind));

  const reducer: KindReducer<DispatchedState<TState>> = {
    kind: primary.kind,

    initialState(room) {
      return {
        own: primary.reducer.initialState(room),
        companions: new Map(companions.map((m) => [m.kind, m.reducer.initialState(room)])),
      };
    },

    rehydrate(state, durableEvents) {
      const own = primary.reducer.rehydrate(
        state.own,
        durableEvents.filter(replayedBy(primary.kind)),
      );

      const rehydrated = companions.map((m) => {
        const events = durableEvents.filter(replayedBy(m.kind));

        return [m.kind, m.reducer.rehydrate(state.companions.get(m.kind), events)] as const;
      });

      return { own, companions: new Map(rehydrated) };
    },

    handle(state, intent, ctx) {
      const kind = kindOf(intent.kind);

      if (kind === primary.kind) {
        const result = primary.reducer.handle(state.own, intent, ctx);

        return result.ok ? { ...result, state: { ...state, own: result.state } } : result;
      }

      const companion = byKind.get(kind);

      if (companion === undefined) {
        return { ok: false, reason: "unknown_intent_kind" };
      }

      const result = companion.reducer.handle(state.companions.get(companion.kind), intent, ctx);

      if (!result.ok) {
        return result;
      }

      const next = new Map(state.companions).set(companion.kind, result.state);

      return { ...result, state: { ...state, companions: next } };
    },

    view(state, viewerUserId) {
      return primary.reducer.view?.(state.own, viewerUserId) ?? null;
    },

    redact(event) {
      const owner = byKind.get(kindOf(event.kind))?.reducer ?? primary.reducer;

      return owner.redact?.(event) ?? event;
    },
  };

  const { driver, table, memberCap } = primary;
  const hasOpenSeat = primary.hasOpenSeat?.bind(primary);
  const intentPolicy = mergePolicies([primary, ...companions]);

  return {
    kind: primary.kind,
    reducer,
    ...(driver && { driver: { next: (state, ctx) => driver.next(state.own, ctx) } }),
    ...(table && { table: { fill: (state) => table.fill(state.own), queueCap: table.queueCap } }),
    ...(hasOpenSeat && { hasOpenSeat: (state) => hasOpenSeat(state.own) }),
    ...(primary.vacate && { vacate: primary.vacate.bind(primary) }),
    ...(primary.metrics && { metrics: primary.metrics.bind(primary) }),
    ...(memberCap !== undefined && { memberCap }),
    ...(intentPolicy && { intentPolicy }),
  };
}
