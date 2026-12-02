import type { ComponentProps } from "react";
import { Input as InputPrimitive } from "@ui-sdk/react/input";

import { inputClassName } from "./input-variants";
import { cn } from "./utils";
import type { WithClassName } from "./utils";

function Input({ className, ...props }: WithClassName<ComponentProps<typeof InputPrimitive>>) {
  return <InputPrimitive className={cn(inputClassName, className)} {...props} />;
}

export { Input };
