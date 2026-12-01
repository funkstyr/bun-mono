import type { Slot } from "../schemas";

export type SlotDraft = { uid: string; setId: string };

export function newSlotDraft(setId: string): SlotDraft {
  return { uid: crypto.randomUUID(), setId };
}

export function slotsToDraft(slots: ReadonlyArray<Slot>): Array<SlotDraft> {
  return slots.map((slot) => newSlotDraft(slot.setId));
}
