import type { ComponentProps } from "react";
import { Textarea as TextareaPrimitive } from "@ui-sdk/react/textarea";

import { textareaClassName } from "./input-variants";
import { cn } from "./utils";
import type { WithClassName } from "./utils";

function Textarea({
  className,
  ...props
}: WithClassName<ComponentProps<typeof TextareaPrimitive>>) {
  return <TextareaPrimitive className={cn(textareaClassName, className)} {...props} />;
}

export { Textarea };
