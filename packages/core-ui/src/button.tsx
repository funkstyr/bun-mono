import type { ComponentProps } from "react";
import { Button as ButtonPrimitive } from "@ui-sdk/react/button";

import { buttonVariants, sdkStateClassName } from "./button-variants";
import type { ButtonVariantProps } from "./button-variants";
import { cn } from "./utils";
import type { WithClassName } from "./utils";

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: WithClassName<ComponentProps<typeof ButtonPrimitive>> & ButtonVariantProps) {
  return (
    <ButtonPrimitive
      className={cn(buttonVariants({ variant, size }), sdkStateClassName, className)}
      {...props}
    />
  );
}

export { Button };
