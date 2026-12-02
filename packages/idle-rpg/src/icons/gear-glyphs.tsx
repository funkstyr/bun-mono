import type { JSX } from "react";

import type { GlyphProps } from "./item-glyphs";

// Smithed gear on the same 24×24 grid as item-glyphs.tsx: the metal colour
// fills the working part; wooden hafts stay wood.

const WOOD = "#8b5a2b";

export function PickaxeGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path
        d="m4.5 20.5 10-11.5"
        stroke={WOOD}
        strokeOpacity={1}
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <path d="M4 9.5Q11 2 21 6.5l-.5 2Q12 5 5.5 11Z" fill={color} />
    </g>
  );
}

export function HarpoonGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path
        d="m3.5 20.5 13-13"
        stroke={WOOD}
        strokeOpacity={1}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <path d="m15 5 6.5-2.5L19 9Z" fill={color} />
      <path d="m15 9.5-2.5 3.5 4-2Z" fill={color} />
    </g>
  );
}

export function SwordGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path d="M17.5 2.5h4v4L10 18l-4-4Z" fill={color} />
      <path d="m4.5 12.5 7 7" stroke="#6b4a2a" strokeWidth={2} strokeLinecap="round" />
      <path
        d="m3 21 3.5-3.5"
        stroke={WOOD}
        strokeOpacity={1}
        strokeWidth={2.5}
        strokeLinecap="round"
      />
    </g>
  );
}

export function AxeGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path
        d="m5 20.5 9.5-13"
        stroke={WOOD}
        strokeOpacity={1}
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <path d="M11 6.5 14 3q5 .5 7 5.5-3.5 0-5.5 3Z" fill={color} />
    </g>
  );
}

export function HelmetGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path d="M4 19v-6q0-9 8-9t8 9v6h-5v-5H9v5Z" fill={color} />
      <path d="M8.5 10.5h7" fill="none" strokeWidth={1.25} />
      <path d="M12 4v6.5" fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={1.25} />
    </g>
  );
}

export function ShieldGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path d="M12 2.5 20 5.5V11q0 7-8 10.5Q4 18 4 11V5.5Z" fill={color} />
      <path
        d="M12 3.5v17M5 10h14"
        fill="none"
        stroke="#fff"
        strokeOpacity={0.35}
        strokeWidth={1.5}
      />
    </g>
  );
}

export function LegsGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path d="M6 3h12l1 18h-5.5L12 10.5 10.5 21H5Z" fill={color} />
      <path d="M6 6h12" fill="none" strokeWidth={1.25} />
    </g>
  );
}

export function ChestplateGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path
        d="M8 3 3 5.5 2.5 11 6 12l.5 9h11l.5-9 3.5-1L21 5.5 16 3q-1.5 2.5-4 2.5T8 3Z"
        fill={color}
      />
      <path d="M12 6v14" fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={1.25} />
    </g>
  );
}
