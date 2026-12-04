import type { ComponentProps } from "react";
import {
  SegmentedControl as SegmentedControlPrimitive,
  SegmentedControlItem as SegmentedControlItemPrimitive,
} from "@ui-sdk/react/segmented-control";

import { buttonVariants, sdkStateClassName } from "./button-variants";
import { cn } from "./utils";
import type { WithClassName } from "./utils";

// A single choice from a few options, drawn as a row of buttons: the checked one is filled.
function SegmentedControl({
  className,
  ...props
}: WithClassName<ComponentProps<typeof SegmentedControlPrimitive>>) {
  return <SegmentedControlPrimitive className={cn("inline-flex gap-1", className)} {...props} />;
}

function SegmentedControlItem({
  className,
  ...props
}: WithClassName<ComponentProps<typeof SegmentedControlItemPrimitive>>) {
  return (
    <SegmentedControlItemPrimitive
      className={cn(
        buttonVariants({ variant: "outline", size: "sm" }),
        sdkStateClassName,
        // `dark:` repeats the checked fill: the outline variant's `dark:bg-input/30` would win otherwise.
        "data-checked:bg-primary data-checked:text-primary-foreground data-checked:border-primary data-checked:hover:bg-primary/85 data-checked:hover:text-primary-foreground dark:data-checked:bg-primary dark:data-checked:border-primary dark:data-checked:hover:bg-primary/85",
        className,
      )}
      {...props}
    />
  );
}

export { SegmentedControl, SegmentedControlItem };
