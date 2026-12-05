import type { ComponentProps } from "react";
import {
  Select,
  SelectContent as SelectContentPrimitive,
  SelectItem as SelectItemPrimitive,
  SelectItemIndicator,
  SelectLabel as SelectLabelPrimitive,
  SelectTrigger as SelectTriggerPrimitive,
  SelectValue,
} from "@ui-sdk/react/select";
import { CheckIcon, ChevronDownIcon } from "lucide-react";

import { cn } from "./utils";
import type { WithClassName, WithStaticChildren } from "./utils";

function SelectLabel({
  className,
  ...props
}: WithClassName<ComponentProps<typeof SelectLabelPrimitive>>) {
  return (
    <SelectLabelPrimitive
      className={cn("text-xs/relaxed font-medium data-disabled:opacity-50", className)}
      {...props}
    />
  );
}

function SelectTrigger({
  className,
  children,
  ...props
}: WithStaticChildren<ComponentProps<typeof SelectTriggerPrimitive>>) {
  return (
    <SelectTriggerPrimitive
      className={cn(
        "border-input dark:bg-input/30 focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive flex h-8 w-full min-w-0 items-center justify-between gap-2 rounded-none border bg-transparent px-2.5 py-1 text-xs outline-none focus-visible:ring-1 data-disabled:pointer-events-none data-disabled:opacity-50 data-placeholder:text-muted-foreground [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      {children}

      <ChevronDownIcon aria-hidden="true" className="text-muted-foreground pointer-events-none" />
    </SelectTriggerPrimitive>
  );
}

function SelectContent({
  className,
  sideOffset = 4,
  ...props
}: WithClassName<ComponentProps<typeof SelectContentPrimitive>>) {
  return (
    <SelectContentPrimitive
      sideOffset={sideOffset}
      className={cn(
        "ring-foreground/10 bg-popover text-popover-foreground max-h-(--available-height) min-w-(--anchor-width) origin-(--transform-origin) overflow-y-auto rounded-none p-0 shadow-md ring-1 transition-[opacity,scale] duration-(--motion-fast) ease-(--ease-enter) data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

function SelectItem({
  className,
  children,
  ...props
}: WithStaticChildren<ComponentProps<typeof SelectItemPrimitive>>) {
  return (
    <SelectItemPrimitive
      className={cn(
        "data-highlighted:bg-accent data-highlighted:text-accent-foreground relative flex w-full cursor-default items-center gap-2 py-2 pr-8 pl-2 text-xs outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      {children}

      <SelectItemIndicator className="pointer-events-none absolute right-2 flex items-center justify-center">
        <CheckIcon aria-hidden="true" />
      </SelectItemIndicator>
    </SelectItemPrimitive>
  );
}

export { Select, SelectContent, SelectItem, SelectLabel, SelectTrigger, SelectValue };
