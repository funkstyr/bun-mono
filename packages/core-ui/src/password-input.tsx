import type { ComponentProps } from "react";
import {
  PasswordInput as PasswordInputPrimitive,
  PasswordInputControl,
  PasswordInputToggle,
} from "@ui-sdk/react/password-input";
import { EyeIcon, EyeOffIcon } from "lucide-react";

import { inputClassName } from "./input-variants";
import { cn } from "./utils";
import type { WithClassName } from "./utils";

function PasswordInput({
  className,
  ...props
}: Omit<WithClassName<ComponentProps<typeof PasswordInputPrimitive>>, "children">) {
  return (
    <PasswordInputPrimitive className={cn("relative flex w-full", className)} {...props}>
      <PasswordInputControl className={cn(inputClassName, "pr-8")} />

      <PasswordInputToggle
        aria-label="Show password"
        className="group text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 absolute inset-y-0 right-0 inline-flex w-8 items-center justify-center outline-none focus-visible:ring-1 data-disabled:pointer-events-none [&_svg]:size-4"
      >
        <EyeIcon aria-hidden="true" className="group-data-visible:hidden" />

        <EyeOffIcon aria-hidden="true" className="hidden group-data-visible:block" />
      </PasswordInputToggle>
    </PasswordInputPrimitive>
  );
}

export { PasswordInput };
