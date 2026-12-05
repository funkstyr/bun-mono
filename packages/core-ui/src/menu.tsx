import type { ComponentProps, ReactNode } from "react";
import {
  Menu,
  MenuCheckboxItem as MenuCheckboxItemPrimitive,
  MenuContent as MenuContentPrimitive,
  MenuGroup,
  MenuGroupLabel as MenuGroupLabelPrimitive,
  MenuItem as MenuItemPrimitive,
  MenuItemIndicator,
  MenuSeparator as MenuSeparatorPrimitive,
  MenuTrigger as MenuTriggerPrimitive,
} from "@ui-sdk/react/menu";
import { CheckIcon } from "lucide-react";

import { buttonVariants, sdkStateClassName } from "./button-variants";
import type { ButtonVariantProps } from "./button-variants";
import { cn } from "./utils";
import type { WithClassName } from "./utils";

function MenuTrigger({
  className,
  variant = "outline",
  size = "default",
  ...props
}: WithClassName<ComponentProps<typeof MenuTriggerPrimitive>> & ButtonVariantProps) {
  return (
    <MenuTriggerPrimitive
      className={cn(buttonVariants({ variant, size }), sdkStateClassName, className)}
      {...props}
    />
  );
}

function MenuContent({
  className,
  align = "end",
  sideOffset = 4,
  ...props
}: WithClassName<ComponentProps<typeof MenuContentPrimitive>>) {
  return (
    <MenuContentPrimitive
      align={align}
      sideOffset={sideOffset}
      className={cn(
        "ring-foreground/10 bg-popover text-popover-foreground max-h-(--available-height) min-w-32 origin-(--transform-origin) overflow-y-auto rounded-none shadow-md ring-1 transition-[opacity,scale] duration-100 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

function MenuGroupLabel({
  className,
  ...props
}: WithClassName<ComponentProps<typeof MenuGroupLabelPrimitive>>) {
  return (
    <MenuGroupLabelPrimitive
      className={cn("text-muted-foreground px-2 py-2 text-xs", className)}
      {...props}
    />
  );
}

const ITEM_CLASS =
  "data-highlighted:bg-accent data-highlighted:text-accent-foreground data-destructive:text-destructive data-destructive:data-highlighted:bg-destructive/10 relative flex cursor-default items-center gap-2 px-2 py-2 text-xs outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg:not([class*='size-'])]:size-4";

function MenuItem({
  className,
  ...props
}: WithClassName<ComponentProps<typeof MenuItemPrimitive>>) {
  return <MenuItemPrimitive className={cn(ITEM_CLASS, className)} {...props} />;
}

// An item that turns an option on or off: a check at its end while it's on.
function MenuCheckboxItem({
  className,
  children,
  ...props
}: Omit<WithClassName<ComponentProps<typeof MenuCheckboxItemPrimitive>>, "children"> & {
  children?: ReactNode;
}) {
  return (
    <MenuCheckboxItemPrimitive className={cn(ITEM_CLASS, "pe-8", className)} {...props}>
      {children}

      <MenuItemIndicator className="absolute end-2 flex size-4 items-center justify-center">
        <CheckIcon aria-hidden="true" />
      </MenuItemIndicator>
    </MenuCheckboxItemPrimitive>
  );
}

function MenuSeparator({
  className,
  ...props
}: WithClassName<ComponentProps<typeof MenuSeparatorPrimitive>>) {
  return <MenuSeparatorPrimitive className={cn("bg-border h-px", className)} {...props} />;
}

export {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
};
