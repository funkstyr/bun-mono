import type { ComponentProps } from "react";
import { Meter as MeterPrimitive } from "@ui-sdk/react/meter";

import { cn } from "./utils";
import type { WithClassName } from "./utils";

// The root alone: wrap any drawing of a quantity (a card count, a gauge) to name and value it.
function Meter({ className, ...props }: WithClassName<ComponentProps<typeof MeterPrimitive>>) {
  return <MeterPrimitive className={cn(className)} {...props} />;
}

export { Meter };
