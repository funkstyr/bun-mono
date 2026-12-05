import type { ComponentProps } from "react";
import { Switch as SwitchPrimitive, SwitchThumb } from "@ui-sdk/react/switch";

import { cn } from "./utils";
import type { WithClassName } from "./utils";

// Added with `shadcn add switch` (ui-sdk-nova), then put on our tokens: the thumb
// slides on the motion tokens, and the track changes colour without a transition.
// A setting that takes effect at once: wrap it and its fixed text in a <label>.
// The track keeps its size on touch screens (min-h-0 / min-w-0 undo the 44px
// rule for buttons); the label around it is the 44px target there instead.
function Switch({
  className,
  size = "default",
  ...props
}: WithClassName<ComponentProps<typeof SwitchPrimitive>> & {
  size?: "sm" | "default";
}) {
  return (
    <SwitchPrimitive
      data-size={size}
      className={cn(
        "peer group/switch relative inline-flex min-h-0 min-w-0 shrink-0 items-center rounded-full border border-transparent outline-none group-has-[:focus-visible]/field-label:border-transparent group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-[size=default]:h-[18.4px] data-[size=default]:w-[32px] data-[size=sm]:h-[14px] data-[size=sm]:w-[24px] dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:bg-primary data-unchecked:bg-input dark:data-unchecked:bg-input/80 data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <SwitchThumb className="bg-background dark:data-checked:bg-primary-foreground dark:data-unchecked:bg-foreground pointer-events-none block rounded-full ring-0 transition-transform duration-(--motion-fast) ease-(--ease-enter) group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3 group-data-[size=default]/switch:data-checked:translate-x-[calc(100%-2px)] group-data-[size=sm]/switch:data-checked:translate-x-[calc(100%-2px)] group-data-[size=default]/switch:data-unchecked:translate-x-0 group-data-[size=sm]/switch:data-unchecked:translate-x-0" />
    </SwitchPrimitive>
  );
}

export { Switch };
