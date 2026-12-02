export type SkillId = "mining" | "smithing";

export const SKILL_IDS: ReadonlyArray<SkillId> = ["mining", "smithing"];

export const SKILL_NAMES: Readonly<Record<SkillId, string>> = {
  mining: "Mining",
  smithing: "Smithing",
};
