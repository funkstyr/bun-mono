import type { SavedWorkout, Slot } from "./schemas";

export type RemovedSlot = { workoutId: string; slotIndex: number; slot: Slot };

export type CascadeDeleteResult = {
  nextWorkouts: Array<SavedWorkout>;
  removedSlots: Array<RemovedSlot>;
};

export function cascadeDeleteSet(
  workouts: ReadonlyArray<SavedWorkout>,
  setId: string,
): CascadeDeleteResult {
  const removedSlots: Array<RemovedSlot> = [];
  const nextWorkouts: Array<SavedWorkout> = [];

  for (const workout of workouts) {
    let matched = false;

    for (const slot of workout.slots) {
      if (slot.setId === setId) {
        matched = true;
        break;
      }
    }

    if (!matched) {
      nextWorkouts.push(workout);
      continue;
    }

    const nextSlots: Array<Slot> = [];

    for (const [i, slot] of workout.slots.entries()) {
      if (slot.setId === setId) {
        removedSlots.push({ workoutId: workout.id, slotIndex: i, slot: { ...slot } });
      } else {
        nextSlots.push(slot);
      }
    }

    nextWorkouts.push({ ...workout, slots: nextSlots });
  }

  return { nextWorkouts, removedSlots };
}
