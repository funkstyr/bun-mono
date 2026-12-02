import type { ComponentProps } from "react";
import {
  Tabs,
  TabsList as TabsListPrimitive,
  TabsPanel as TabsPanelPrimitive,
  TabsTab as TabsTabPrimitive,
} from "@ui-sdk/react/tabs";

import { cn } from "./utils";
import type { WithClassName } from "./utils";

function TabsList({
  className,
  ...props
}: WithClassName<ComponentProps<typeof TabsListPrimitive>>) {
  return <TabsListPrimitive className={cn("flex border-b", className)} {...props} />;
}

function TabsTab({ className, ...props }: WithClassName<ComponentProps<typeof TabsTabPrimitive>>) {
  return (
    <TabsTabPrimitive
      className={cn(
        "text-muted-foreground hover:text-foreground data-selected:border-foreground data-selected:text-foreground focus-visible:ring-ring/50 -mb-px cursor-pointer border-b-2 border-transparent px-4 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 data-disabled:pointer-events-none data-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

function TabsPanel({
  className,
  ...props
}: WithClassName<ComponentProps<typeof TabsPanelPrimitive>>) {
  return <TabsPanelPrimitive className={cn("outline-none", className)} {...props} />;
}

export { Tabs, TabsList, TabsPanel, TabsTab };
