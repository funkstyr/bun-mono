import type { ComponentProps } from "react";
import { Toggle as TogglePrimitive } from "@ui-sdk/react/toggle";

import { buttonVariants, sdkStateClassName } from "./button-variants";
import type { ButtonVariantProps } from "./button-variants";
import { cn } from "./utils";
import type { WithClassName } from "./utils";

// A two-state button: keep its label fixed ("Mute sounds") and let `pressed` carry the state.
function Toggle({
  className,
  variant = "ghost",
  size = "icon",
  ...props
}: WithClassName<ComponentProps<typeof TogglePrimitive>> & ButtonVariantProps) {
  return (
    <TogglePrimitive
      className={cn(buttonVariants({ variant, size }), sdkStateClassName, className)}
      {...props}
    />
  );
}

export { Toggle };
