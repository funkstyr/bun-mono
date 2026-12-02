export type SkillId = "mining" | "smithing" | "fishing" | "cooking" | "woodcutting";

export const SKILL_IDS: ReadonlyArray<SkillId> = [
  "mining",
  "smithing",
  "fishing",
  "cooking",
  "woodcutting",
];

export const SKILL_NAMES: Readonly<Record<SkillId, string>> = {
  mining: "Mining",
  smithing: "Smithing",
  fishing: "Fishing",
  cooking: "Cooking",
  woodcutting: "Woodcutting",
};
