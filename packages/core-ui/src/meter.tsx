import type { ComponentProps, CSSProperties } from "react";
import {
  MeterIndicator as MeterIndicatorPrimitive,
  Meter as MeterPrimitive,
  MeterTrack as MeterTrackPrimitive,
} from "@ui-sdk/react/meter";
import type { RenderProp } from "@ui-sdk/react/primitive";

import { cn } from "./utils";
import type { WithClassName } from "./utils";

// Names and values a quantity. With no children it draws a track filled as far as
// its value; pass children to draw the quantity another way (a card count, a gauge).
function Meter({ children, ...props }: WithClassName<ComponentProps<typeof MeterPrimitive>>) {
  return (
    <MeterPrimitive {...props}>
      {children ?? (
        <MeterTrack>
          <MeterIndicator />
        </MeterTrack>
      )}
    </MeterPrimitive>
  );
}

function MeterTrack({
  className,
  ...props
}: WithClassName<ComponentProps<typeof MeterTrackPrimitive>>) {
  return (
    <MeterTrackPrimitive
      className={cn("bg-muted h-1.5 overflow-hidden rounded-full", className)}
      {...props}
    />
  );
}

type MeterIndicatorProps = WithClassName<ComponentProps<typeof MeterIndicatorPrimitive>> & {
  // Fill to this fraction (0–1) rather than the meter's value, when the bar shows
  // something finer than the value it names (XP into a Level under the Level).
  fraction?: number;
};

// ui-sdk sizes the indicator from the value with an inline width; a render function
// is the one place that width can be replaced.
function fillTo(fraction: number): RenderProp {
  const width = `${Math.round(fraction * 100)}%`;

  return ({ style, ...indicatorProps }: ComponentProps<"div">) => (
    <div {...indicatorProps} style={withWidth(style, width)} />
  );
}

function withWidth(style: CSSProperties | undefined, width: string): CSSProperties {
  return { ...style, width };
}

function MeterIndicator({ className, fraction, ...props }: MeterIndicatorProps) {
  const classes = cn("bg-primary h-full rounded-full", className);

  if (fraction === undefined) {
    return <MeterIndicatorPrimitive className={classes} {...props} />;
  }

  return <MeterIndicatorPrimitive className={classes} render={fillTo(fraction)} {...props} />;
}

export { Meter, MeterIndicator, MeterTrack };
