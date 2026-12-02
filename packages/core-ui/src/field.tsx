import type { ComponentProps } from "react";
import {
  Field as FieldPrimitive,
  FieldDescription as FieldDescriptionPrimitive,
  FieldError as FieldErrorPrimitive,
  FieldLabel as FieldLabelPrimitive,
} from "@ui-sdk/react/field";

import { cn } from "./utils";
import type { WithClassName } from "./utils";

function Field({ className, ...props }: WithClassName<ComponentProps<typeof FieldPrimitive>>) {
  return <FieldPrimitive className={cn("grid gap-2", className)} {...props} />;
}

function FieldLabel({
  className,
  ...props
}: WithClassName<ComponentProps<typeof FieldLabelPrimitive>>) {
  return (
    <FieldLabelPrimitive
      className={cn(
        "flex items-center gap-2 text-xs leading-none select-none data-disabled:opacity-50 data-invalid:text-destructive",
        className,
      )}
      {...props}
    />
  );
}

function FieldDescription({
  className,
  ...props
}: WithClassName<ComponentProps<typeof FieldDescriptionPrimitive>>) {
  return (
    <FieldDescriptionPrimitive
      className={cn("text-muted-foreground text-xs/relaxed", className)}
      {...props}
    />
  );
}

function FieldError({
  className,
  ...props
}: WithClassName<ComponentProps<typeof FieldErrorPrimitive>>) {
  return <FieldErrorPrimitive className={cn("text-destructive text-xs", className)} {...props} />;
}

export { Field, FieldDescription, FieldError, FieldLabel };
