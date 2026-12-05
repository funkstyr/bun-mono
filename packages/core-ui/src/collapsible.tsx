import type { ComponentProps } from "react";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger as CollapsibleTriggerPrimitive,
} from "@ui-sdk/react/collapsible";
import { ChevronDownIcon } from "lucide-react";

import { cn } from "./utils";
import type { WithStaticChildren } from "./utils";

function CollapsibleTrigger({
  className,
  children,
  ...props
}: WithStaticChildren<ComponentProps<typeof CollapsibleTriggerPrimitive>>) {
  return (
    <CollapsibleTriggerPrimitive
      className={cn(
        "group hover:bg-accent focus-visible:ring-ring/50 flex w-full items-center justify-between px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2",
        className,
      )}
      {...props}
    >
      {children}

      <ChevronDownIcon
        aria-hidden="true"
        className="text-muted-foreground size-4 transition-transform duration-(--motion-fast) group-data-closed:-rotate-90"
      />
    </CollapsibleTriggerPrimitive>
  );
}

export { Collapsible, CollapsiblePanel, CollapsibleTrigger };
