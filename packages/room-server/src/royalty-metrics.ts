import type { Attributes, Counter, Histogram, Meter } from "@opentelemetry/api";

import type { RoyaltySignal } from "./royalty-signals";

// OTel instruments for how people play Royalty, fed by `RoyaltySignal`s.
// Labels are small fixed sets; player ids, seeds and slugs never become labels.

type Instruments = {
  moves: Counter;
  decision: Histogram;
  results: Counter;
  dealt: Counter;
  vacated: Counter;
};

export type RoyaltyInstruments = { record: (signal: RoyaltySignal, base: Attributes) => void };

const instrumentsByMeter = new WeakMap<Meter, Instruments>();

function instrumentsFor(meter: Meter): Instruments {
  const cached = instrumentsByMeter.get(meter);

  if (cached !== undefined) {
    return cached;
  }

  const created: Instruments = {
    moves: meter.createCounter("royalty.moves", {
      description: "Moves by human Players, by action, hand type and lead or beat",
      unit: "{move}",
    }),
    decision: meter.createHistogram("royalty.decision.duration", {
      description: "Time a human Player took to move, from their turn starting",
      unit: "s",
      advice: { explicitBucketBoundaries: [0.5, 1, 2, 3, 5, 8, 13, 20, 30, 60, 120] },
    }),
    results: meter.createCounter("royalty.seat.results", {
      description: "Seats at the end of a Game, by who was dealt in, who finished and the title",
      unit: "{seat}",
    }),
    dealt: meter.createCounter("royalty.seats.dealt", {
      description: "Human Seats dealt into a Game",
      unit: "{seat}",
    }),
    vacated: meter.createCounter("royalty.seats.vacated", {
      description: "Human Seats handed to a bot mid-Game",
      unit: "{seat}",
    }),
  };

  instrumentsByMeter.set(meter, created);

  return created;
}

export function royaltyInstruments(meter: Meter): RoyaltyInstruments {
  const instruments = instrumentsFor(meter);

  return {
    record: (signal, base) => {
      switch (signal.kind) {
        case "royalty.move": {
          const kind = { action: signal.action, phase: signal.phase };

          instruments.moves.add(1, {
            ...base,
            occupant: "human",
            ...kind,
            hand_type: signal.handType ?? "none",
          });
          instruments.decision.record(signal.decisionMs / 1000, { ...base, ...kind });

          return;
        }

        case "royalty.seat_result":
          instruments.results.add(1, {
            ...base,
            occupant: signal.occupant,
            finished_by: signal.finishedBy,
            strategy: signal.strategy ?? "none",
            title: signal.title,
            human_seats: signal.humanSeats,
          });

          return;
        case "royalty.seat_dealt":
          instruments.dealt.add(1, { ...base, human_seats: signal.humanSeats });

          return;
        case "royalty.seat_vacated":
          instruments.vacated.add(1, base);

          return;
        case "royalty.game_archived":
          return;
      }
    },
  };
}
