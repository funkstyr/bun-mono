import { nextAlarmAt, timerDue } from "./room-timers";
import type { PendingVacate } from "./room-timers";

// What is known of a time held only in memory: `unknown` once the object
// has woken without it.
type Known = { at: number | null } | "unknown";

// The part of the object's storage the alarm writes.
export type AlarmStorage = Pick<DurableObjectStorage, "setAlarm" | "deleteAlarm">;

// The timers kept in the store, as they stand when the alarm is armed.
export type StoredTimers = { refreshAt: number | null; vacates: ReadonlyArray<PendingVacate> };

// The Room's one alarm, written only when its time changes. The bot driver's
// next tick lives in memory alone: it is due within seconds and recomputed
// from the state on every step, so storing it would cost a row per bot move.
// After a wake that forgot it, the alarm ticks the driver at once, which at
// worst moves a bot a moment early. Vacates and the Listing refresh stay in
// the store, since they outlive a hibernation: `arm` is handed them.
export class RoomAlarm {
  private readonly storage: AlarmStorage;
  private driver: Known = "unknown";
  private armed: Known = "unknown";
  private writes = 0;

  constructor(storage: AlarmStorage) {
    this.storage = storage;
  }

  // Alarm sets and deletes so far: each one is a row written on Cloudflare.
  alarmWrites(): number {
    return this.writes;
  }

  setDriver(at: number | null): void {
    this.driver = { at };
  }

  // Whether nothing is known to be pending for the driver.
  driverIdle(): boolean {
    return this.driver === "unknown" || this.driver.at === null;
  }

  // On waking: whether the driver's tick is due (always, if forgotten).
  driverDue(now: number): boolean {
    return this.driver === "unknown" || timerDue(this.driver.at, now);
  }

  // Sets the alarm for the earliest pending timer, or clears it, unless it
  // is already so.
  async arm({ refreshAt, vacates }: StoredTimers): Promise<void> {
    const at = nextAlarmAt({
      driverAt: this.driver === "unknown" ? null : this.driver.at,
      refreshAt,
      vacates,
    });

    if (this.armed !== "unknown" && this.armed.at === at) {
      return;
    }

    if (at === null) {
      await this.storage.deleteAlarm();
    } else {
      await this.storage.setAlarm(at);
    }

    this.armed = { at };
    this.writes += 1;
  }

  // The alarm has just fired: it is no longer set.
  fired(): void {
    this.armed = { at: null };
  }
}
