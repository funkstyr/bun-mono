import type { JSX } from "react";

// Every glyph is drawn on a 24×24 grid. Outlines inherit the parent <svg>'s
// currentColor stroke so they follow the theme; fills carry the Item's colour.

const ROCK = "#8a8f96";
const LURE = "#f5e27a";

export type GlyphProps = { color: string };

export function OreGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path d="M3 15 6.5 8 12.5 4.5 18.5 7.5 21 14.5 16 20H8Z" fill={ROCK} />
      <path d="m8 11 2.5-1.5 1 2.5-2.5 1.5Z" fill={color} />
      <path d="m13.5 7.5 2.5.5-.5 2.5-2.5-.5Z" fill={color} />
      <path d="m13 14.5 3-1 1 3-3 1Z" fill={color} />
    </g>
  );
}

export function BarGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path d="M2.5 18 6 9.5h12l3.5 8.5Z" fill={color} />
      <path d="M6 9.5h12l-1 2.5H7Z" fill="#fff" fillOpacity={0.35} stroke="none" />
    </g>
  );
}

export function FishGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path d="M2.5 12Q9 5 16 12q-7 7-13.5 0Z" fill={color} />
      <path d="m16 12 5.5-4.5-1 4.5 1 4.5Z" fill={color} />
      <circle cx={6.5} cy={11} r={0.9} fill="currentColor" stroke="none" />
    </g>
  );
}

export function SwordfishGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path d="M6 12q5-6 11 0-6 6-11 0Z" fill={color} />
      <path d="M6.5 11.3.8 12l5.7.7Z" fill={color} />
      <path d="m10 8.5 3.5-5 .5 6Z" fill={color} />
      <path d="m17 12 5-5-1.5 5 1.5 5Z" fill={color} />
      <circle cx={8.5} cy={11.3} r={0.8} fill="currentColor" stroke="none" />
    </g>
  );
}

export function SharkGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path d="M1.5 13.5Q10 7 18 12.5q-8 5.5-16.5 1Z" fill={color} />
      <path d="m8 10 3.5-6.5 1.5 6.5Z" fill={color} />
      <path d="m17.5 12.5 5-6-2 6 2 5.5Z" fill={color} />
      <circle cx={5} cy={12.3} r={0.8} fill="currentColor" stroke="none" />
    </g>
  );
}

export function AnglerfishGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path d="m18.5 13.5 4-3.5v7.5Z" fill={color} />
      <path d="M3.5 14Q3.5 7 11 7.5t8 6q-1 6-8 6t-7.5-5.5Z" fill={color} />
      <path d="M9 7.6Q9 2.5 5 3.5" fill="none" />
      <circle cx={5} cy={4.2} r={1.3} fill={LURE} />
      <path d="M4 15.5h5" fill="none" />
      <circle cx={9} cy={11.5} r={0.9} fill="currentColor" stroke="none" />
    </g>
  );
}

export function ShrimpGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path d="M16.5 5.5q5 5.5-.5 11-5 4.5-10 1l2-2q4 2.5 6.5-.5 3-3.5 0-7.5Z" fill={color} />
      <path d="m6 17.5-3.5 2 1-4.5Z" fill={color} />
      <path d="M16.5 5.5Q18.5 2.5 22 2.5" fill="none" />
      <circle cx={17} cy={8} r={0.8} fill="currentColor" stroke="none" />
    </g>
  );
}

export function LobsterGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path d="M10.5 7.5 7 6m6.5 1.5L17 6" fill="none" />
      <path d="M7.5 6.5Q3 6.5 3 2.5q2.5 1 3-1 3 2 1.5 5Z" fill={color} />
      <path d="M16.5 6.5q4.5 0 4.5-4-2.5 1-3-1-3 2-1.5 5Z" fill={color} />
      <path d="M10 10h4v7.5l1.5 3.5h-7l1.5-3.5Z" fill={color} />
      <ellipse cx={12} cy={8.5} rx={2.6} ry={3} fill={color} />
      <path d="M10.5 12.5h3m-3 2.5h3" fill="none" />
    </g>
  );
}

// Rising steam marks cooked food.
// A cut log lying on its side: bark tinted with the tree's colour, pale end grain.
export function LogGlyph({ color }: GlyphProps): JSX.Element {
  return (
    <g>
      <path d="M5 8h13v9H5Z" fill={color} />
      <path d="M8 10.5h7m-5 4h6" fill="none" strokeWidth={0.75} strokeLinecap="round" />
      <ellipse cx={18} cy={12.5} rx={3} ry={4.5} fill="#e8cf9e" />
      <ellipse cx={18} cy={12.5} rx={1.4} ry={2.2} fill="none" strokeWidth={0.6} />
      <ellipse cx={5} cy={12.5} rx={3} ry={4.5} fill={color} />
    </g>
  );
}

export function SteamGlyph(): JSX.Element {
  return (
    <path
      d="M18 6.5q-1.5-1.5 0-3t0-3M21.5 6.5q-1.5-1.5 0-3t0-3"
      fill="none"
      strokeWidth={1.2}
      strokeLinecap="round"
      strokeOpacity={0.8}
    />
  );
}
