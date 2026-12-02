import type { JSX } from "react";

import type { SkillId } from "../content/skills";

const ROCK = "#8a8f96";
const WOOD = "#8b5a2b";
const STEEL = "#9db0c2";
const IRON = "#5f6870";
const EMBER = "#f08a3c";
const BOBBER = "#e0483a";
const BARK = "#6b4423";
const LEAF = "#4f8f3a";

function MiningGlyph(): JSX.Element {
  return (
    <g>
      <path d="M2 21 4.5 15.5 9 13l4.5 2 2 6Z" fill={ROCK} />
      <path
        d="m8.5 18 10.5-12"
        stroke={WOOD}
        strokeOpacity={1}
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <path d="M8.5 6.5Q15 0 22.5 4.5l-.5 2Q15 3 10 8Z" fill={STEEL} />
    </g>
  );
}

function SmithingGlyph(): JSX.Element {
  return (
    <g>
      <path
        d="M2 8.5h13.5q4 0 6.5-2.5v3.5q-2.5 2.5-6 2.5h-1l-1.5 3H9L7.5 12H6Q3 12 2 8.5Z"
        fill={IRON}
      />
      <path d="M9 15h4.5v2.5H9Z" fill={IRON} />
      <path d="M6 17.5h10.5V21H6Z" fill={IRON} />
      <circle cx={9} cy={4.5} r={1} fill={EMBER} stroke="none" />
      <circle cx={13} cy={3} r={0.8} fill={EMBER} stroke="none" />
      <circle cx={16} cy={5} r={0.7} fill={EMBER} stroke="none" />
    </g>
  );
}

function FishingGlyph(): JSX.Element {
  return (
    <g>
      <path
        d="M12 1.5v3.5m0 5v6.5a4 4 0 0 1-8 0L6 15"
        fill="none"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeOpacity={0.9}
      />
      <circle cx={12} cy={7.5} r={2.5} fill={BOBBER} />
      <path d="M14 21q2-1.5 4 0t4 0" fill="none" strokeWidth={1.25} strokeLinecap="round" />
    </g>
  );
}

function CookingGlyph(): JSX.Element {
  return (
    <g>
      <path d="M4 10.5h16V16q0 4-4 4H8q-4 0-4-4Z" fill={IRON} />
      <path d="M2.5 9h19v2h-19Z" fill={IRON} />
      <path
        d="M8 2.5q-1.5 1.5 0 3t0 3m4-6q-1.5 1.5 0 3t0 3m4-6q-1.5 1.5 0 3t0 3"
        fill="none"
        strokeWidth={1.2}
        strokeLinecap="round"
      />
      <path d="M10 21.5q2-2.5 4 0Z" fill={EMBER} stroke="none" />
    </g>
  );
}

// A tree with an axe bitten into its trunk.
function WoodcuttingGlyph(): JSX.Element {
  return (
    <g>
      <path d="M12 2.5 19 11h-3l3.5 4.5h-15L8 11H5Z" fill={LEAF} />
      <path d="M10.5 15.5h3V21h-3Z" fill={BARK} />
      <path
        d="m14 17.5 7-5"
        stroke={WOOD}
        strokeOpacity={1}
        strokeWidth={1.75}
        strokeLinecap="round"
      />
      <path d="m12.5 15.5 2.5-1.5 1 3-2.5 1Z" fill={STEEL} />
    </g>
  );
}

const SKILL_GLYPHS: Readonly<Record<SkillId, () => JSX.Element>> = {
  mining: MiningGlyph,
  smithing: SmithingGlyph,
  fishing: FishingGlyph,
  cooking: CookingGlyph,
  woodcutting: WoodcuttingGlyph,
};

type SkillIconProps = {
  skill: SkillId;
  className?: string | undefined;
};

// Decorative: the Skill's name is always rendered beside it.
export function SkillIcon({ skill, className }: SkillIconProps): JSX.Element {
  const Glyph = SKILL_GLYPHS[skill];

  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      className={className ?? "size-5 shrink-0"}
      stroke="currentColor"
      strokeOpacity={0.55}
      strokeWidth={0.75}
      strokeLinejoin="round"
    >
      <Glyph />
    </svg>
  );
}
