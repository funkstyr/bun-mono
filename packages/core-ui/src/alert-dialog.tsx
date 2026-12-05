import type { ComponentProps } from "react";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose as AlertDialogClosePrimitive,
  AlertDialogContent as AlertDialogContentPrimitive,
  AlertDialogDescription as AlertDialogDescriptionPrimitive,
  AlertDialogTitle as AlertDialogTitlePrimitive,
  AlertDialogTrigger as AlertDialogTriggerPrimitive,
} from "@ui-sdk/react/alert-dialog";

import { buttonVariants, sdkStateClassName } from "./button-variants";
import type { ButtonVariantProps } from "./button-variants";
import { cn } from "./utils";
import type { WithClassName } from "./utils";

function AlertDialogTrigger({
  className,
  variant = "default",
  size = "default",
  ...props
}: WithClassName<ComponentProps<typeof AlertDialogTriggerPrimitive>> & ButtonVariantProps) {
  return (
    <AlertDialogTriggerPrimitive
      className={cn(buttonVariants({ variant, size }), sdkStateClassName, className)}
      {...props}
    />
  );
}

function AlertDialogContent({
  className,
  ...props
}: WithClassName<ComponentProps<typeof AlertDialogContentPrimitive>>) {
  return (
    <>
      <AlertDialogBackdrop className="fixed inset-0 z-50 bg-black/50 transition-opacity duration-(--motion-fast) ease-(--ease-enter) data-ending-style:opacity-0 data-starting-style:opacity-0" />

      <AlertDialogContentPrimitive
        className={cn(
          "bg-card text-card-foreground ring-foreground/10 fixed top-1/2 left-1/2 z-50 grid w-full max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-none p-4 ring-1 transition-all duration-(--motion-fast) ease-(--ease-enter) data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
          className,
        )}
        {...props}
      />
    </>
  );
}

function AlertDialogHeader({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex flex-col gap-1 text-left", className)} {...props} />;
}

function AlertDialogFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
      {...props}
    />
  );
}

function AlertDialogTitle({
  className,
  ...props
}: WithClassName<ComponentProps<typeof AlertDialogTitlePrimitive>>) {
  return <AlertDialogTitlePrimitive className={cn("text-sm font-medium", className)} {...props} />;
}

function AlertDialogDescription({
  className,
  ...props
}: WithClassName<ComponentProps<typeof AlertDialogDescriptionPrimitive>>) {
  return (
    <AlertDialogDescriptionPrimitive
      className={cn("text-muted-foreground text-xs/relaxed", className)}
      {...props}
    />
  );
}

function AlertDialogClose({
  className,
  variant = "outline",
  size = "default",
  ...props
}: WithClassName<ComponentProps<typeof AlertDialogClosePrimitive>> & ButtonVariantProps) {
  return (
    <AlertDialogClosePrimitive
      className={cn(buttonVariants({ variant, size }), sdkStateClassName, className)}
      {...props}
    />
  );
}

export {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
};
