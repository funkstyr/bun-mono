import type { JSX } from "react";

const SVG_PROPS = {
  viewBox: "0 0 320 180",
  className: "h-full w-full",
  "aria-hidden": true,
  focusable: false,
} as const;

export function TicTacToeArt(): JSX.Element {
  return (
    <svg {...SVG_PROPS}>
      <g stroke="currentColor" strokeWidth="4" strokeLinecap="round" opacity="0.35">
        <line x1="135" y1="30" x2="135" y2="150" />
        <line x1="185" y1="30" x2="185" y2="150" />
        <line x1="95" y1="70" x2="225" y2="70" />
        <line x1="95" y1="110" x2="225" y2="110" />
      </g>

      <g stroke="#0ea5e9" strokeWidth="6" strokeLinecap="round">
        <path d="M100 35 L125 60 M125 35 L100 60" />
        <path d="M148 78 L172 102 M172 78 L148 102" />
        <path d="M195 118 L220 143 M220 118 L195 143" />
      </g>

      <g stroke="#6366f1" strokeWidth="6" fill="none">
        <circle cx="210" cy="50" r="13" />
        <circle cx="113" cy="130" r="13" />
      </g>

      <line
        x1="92"
        y1="28"
        x2="228"
        y2="150"
        stroke="#f43f5e"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.85"
      />
    </svg>
  );
}

const ROYALTY_CARDS = [
  { rotate: -24, label: "J", color: "#1f2937" },
  { rotate: -8, label: "Q", color: "#dc2626" },
  { rotate: 8, label: "K", color: "#1f2937" },
  { rotate: 24, label: "A", color: "#dc2626" },
] as const;

export function RoyaltyArt(): JSX.Element {
  return (
    <svg {...SVG_PROPS}>
      {ROYALTY_CARDS.map(({ rotate, label, color }) => (
        <g key={label} transform={`rotate(${rotate} 160 190)`}>
          <rect
            x="132"
            y="52"
            width="56"
            height="82"
            rx="6"
            fill="#fffbeb"
            stroke="#b45309"
            strokeWidth="2"
          />
          <text x="140" y="72" fontSize="16" fontWeight="700" fill={color} fontFamily="serif">
            {label}
          </text>
        </g>
      ))}

      <path
        d="M136 40 L144 18 L154 32 L160 12 L166 32 L176 18 L184 40 Z"
        fill="#f59e0b"
        stroke="#b45309"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const INTERVAL_BARS = [24, 40, 24, 40, 24, 40, 24].map((height, i) => ({
  x: 190 + i * 14,
  height,
  done: i < 4,
}));

export function WorkoutTimerArt(): JSX.Element {
  return (
    <svg {...SVG_PROPS}>
      <circle
        cx="110"
        cy="90"
        r="52"
        fill="none"
        stroke="currentColor"
        strokeWidth="10"
        opacity="0.15"
      />

      <circle
        cx="110"
        cy="90"
        r="52"
        fill="none"
        stroke="#10b981"
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray="327"
        strokeDashoffset="110"
        transform="rotate(-90 110 90)"
      />

      <text
        x="110"
        y="98"
        textAnchor="middle"
        fontSize="24"
        fontWeight="700"
        fill="currentColor"
        fontFamily="ui-monospace, monospace"
      >
        0:45
      </text>

      <g>
        {INTERVAL_BARS.map(({ x, height, done }) => (
          <rect
            key={x}
            x={x}
            y={130 - height}
            width="9"
            height={height}
            rx="2"
            fill={height > 30 ? "#10b981" : "#14b8a6"}
            opacity={done ? 1 : 0.35}
          />
        ))}
      </g>
    </svg>
  );
}

export function IdleRpgArt(): JSX.Element {
  return (
    <svg {...SVG_PROPS}>
      <path d="M40 140 Q70 100 100 140 Z" fill="#78716c" />
      <circle cx="66" cy="126" r="4" fill="#fbbf24" />
      <circle cx="78" cy="132" r="3" fill="#38bdf8" />

      <g transform="rotate(-35 120 80)">
        <rect x="117" y="60" width="6" height="70" rx="2" fill="#92400e" />
        <path
          d="M95 64 Q120 46 145 64 L140 68 Q120 56 100 68 Z"
          fill="#a8a29e"
          stroke="#57534e"
          strokeWidth="2"
        />
      </g>

      <path
        d="M200 92 Q225 72 250 92 Q225 112 200 92 Z M250 92 L264 82 L264 102 Z"
        fill="#38bdf8"
        stroke="#0369a1"
        strokeWidth="2"
      />
      <circle cx="212" cy="89" r="2.5" fill="#0c4a6e" />

      <path
        d="M210 52 q6 -10 0 -20 M222 52 q6 -10 0 -20"
        stroke="#f97316"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
        opacity="0.7"
      />

      <rect x="40" y="154" width="240" height="8" rx="4" fill="currentColor" opacity="0.15" />
      <rect x="40" y="154" width="168" height="8" rx="4" fill="#8b5cf6" />
    </svg>
  );
}
