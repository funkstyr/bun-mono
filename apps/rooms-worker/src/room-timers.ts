// The pure half of a Room's timers. A Durable Object has one alarm, so the
// bot driver's next tick, every pending vacate and the Lobby Listing's next
// refresh share it: the alarm is set for whichever comes first, and on waking
// the Room runs everything now due.

// The grace before a gone guest's Seat or queue spot is freed. Shared with
// the Bun server's actor, so both hosts follow one rule.
export { VACATE_GRACE_MS } from "@projects/room-protocol/limits";

export type PendingVacate = { userId: string; at: number };

// Each timer's next time, null when it has nothing pending.
export type PendingTimers = {
  driverAt: number | null;
  refreshAt: number | null;
  vacates: ReadonlyArray<PendingVacate>;
};

export function nextAlarmAt(timers: PendingTimers): number | null {
  const times = [
    ...timers.vacates.map((v) => v.at),
    ...[timers.driverAt, timers.refreshAt].filter((at) => at !== null),
  ];

  return times.length === 0 ? null : Math.min(...times);
}

export function dueVacates(
  vacates: ReadonlyArray<PendingVacate>,
  now: number,
): Array<PendingVacate> {
  return vacates.filter((v) => v.at <= now);
}

// A one-off timer (the driver's tick, the Listing refresh) is due once its
// time has come; null is "none pending".
export function timerDue(at: number | null, now: number): boolean {
  return at !== null && at <= now;
}
