import type { ComponentProps } from "react";
import {
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInput as NumberInputPrimitive,
  NumberInputIncrement,
} from "@ui-sdk/react/number-input";
import { MinusIcon, PlusIcon } from "lucide-react";

import { buttonVariants, sdkStateClassName } from "./button-variants";
import { inputClassName } from "./input-variants";
import { cn } from "./utils";

type NumberInputProps = Omit<
  ComponentProps<typeof NumberInputPrimitive>,
  "className" | "children"
> & {
  className?: string | undefined;
  controlClassName?: string | undefined;
};

// A stepper: − [value] +. The step buttons repeat while held and stop at min/max. On touch
// screens the steps grow to 44px (styles.css) and the value narrows, so two still fit a phone row.
function NumberInput({ className, controlClassName, step = 1, ...props }: NumberInputProps) {
  const stepButtonClassName = cn(
    buttonVariants({ variant: "outline", size: "icon-sm" }),
    sdkStateClassName,
  );

  return (
    <NumberInputPrimitive step={step} {...props}>
      <NumberInputGroup className={cn("flex items-center gap-1", className)}>
        <NumberInputDecrement aria-label={`Decrease by ${step}`} className={stepButtonClassName}>
          <MinusIcon aria-hidden="true" />
        </NumberInputDecrement>

        <NumberInputControl
          className={cn(inputClassName, "w-16 text-center pointer-coarse:w-12", controlClassName)}
        />

        <NumberInputIncrement aria-label={`Increase by ${step}`} className={stepButtonClassName}>
          <PlusIcon aria-hidden="true" />
        </NumberInputIncrement>
      </NumberInputGroup>
    </NumberInputPrimitive>
  );
}

export { NumberInput };
