import type { ComponentProps } from "react";
import {
  Dialog,
  DialogBackdrop,
  DialogClose as DialogClosePrimitive,
  DialogContent as DialogContentPrimitive,
  DialogDescription as DialogDescriptionPrimitive,
  DialogTitle as DialogTitlePrimitive,
  DialogTrigger as DialogTriggerPrimitive,
} from "@ui-sdk/react/dialog";
import { XIcon } from "lucide-react";

import { buttonVariants, sdkStateClassName } from "./button-variants";
import type { ButtonVariantProps } from "./button-variants";
import { cn } from "./utils";
import type { WithClassName, WithStaticChildren } from "./utils";

function DialogTrigger({
  className,
  variant = "default",
  size = "default",
  ...props
}: WithClassName<ComponentProps<typeof DialogTriggerPrimitive>> & ButtonVariantProps) {
  return (
    <DialogTriggerPrimitive
      className={cn(buttonVariants({ variant, size }), sdkStateClassName, className)}
      {...props}
    />
  );
}

function DialogContent({
  className,
  children,
  showClose = true,
  ...props
}: WithStaticChildren<ComponentProps<typeof DialogContentPrimitive>> & { showClose?: boolean }) {
  return (
    <>
      <DialogBackdrop className="fixed inset-0 z-50 bg-black/50 transition-opacity duration-(--motion-fast) ease-(--ease-enter) data-ending-style:opacity-0 data-starting-style:opacity-0" />

      <DialogContentPrimitive
        className={cn(
          "bg-card text-card-foreground ring-foreground/10 fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-none p-4 ring-1 transition-all duration-(--motion-fast) ease-(--ease-enter) data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
          className,
        )}
        {...props}
      >
        {children}

        {showClose ? (
          <DialogClosePrimitive
            aria-label="Close"
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 absolute top-3 right-3 inline-flex size-6 items-center justify-center rounded-none outline-none focus-visible:ring-1 pointer-coarse:top-1 pointer-coarse:right-1"
          >
            <XIcon aria-hidden="true" className="size-4" />
          </DialogClosePrimitive>
        ) : null}
      </DialogContentPrimitive>
    </>
  );
}

function DialogHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-col gap-1 pr-8 text-left pointer-coarse:pr-10", className)}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
      {...props}
    />
  );
}

function DialogTitle({
  className,
  ...props
}: WithClassName<ComponentProps<typeof DialogTitlePrimitive>>) {
  return <DialogTitlePrimitive className={cn("text-sm font-medium", className)} {...props} />;
}

function DialogDescription({
  className,
  ...props
}: WithClassName<ComponentProps<typeof DialogDescriptionPrimitive>>) {
  return (
    <DialogDescriptionPrimitive
      className={cn("text-muted-foreground text-xs/relaxed", className)}
      {...props}
    />
  );
}

function DialogClose({
  className,
  variant = "outline",
  size = "default",
  ...props
}: WithClassName<ComponentProps<typeof DialogClosePrimitive>> & ButtonVariantProps) {
  return (
    <DialogClosePrimitive
      className={cn(buttonVariants({ variant, size }), sdkStateClassName, className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
};
