import { cloneElement, createContext, useContext, useId, useMemo } from "react";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import { Label } from "./label";
import { cn } from "./utils";

type FieldError = { message?: string } | string | undefined;

type FieldLike = {
  name: string;
  state: { meta: { errors: Array<FieldError> } };
};

type FormControlSlotProps = {
  id?: string | undefined;
  name?: string | undefined;
  "aria-invalid"?: boolean | undefined;
  "aria-describedby"?: string | undefined;
};

type FormFieldContextValue = {
  id: string;
  name: string;
  errorIds: string;
  hasError: boolean;
  errorMessages: Array<string>;
};

const FormFieldContext = createContext<FormFieldContextValue | null>(null);

function useFormFieldContext() {
  const ctx = useContext(FormFieldContext);

  if (!ctx) {
    throw new Error("FormField components must be used inside <FormField>");
  }

  return ctx;
}

function getErrorMessage(error: FieldError): string | undefined {
  if (!error) {
    return undefined;
  }

  if (error instanceof Object) {
    return error.message;
  }

  return error;
}

function FormField({ field, children }: { field: FieldLike; children: ReactNode }) {
  const id = useId();

  const errorMessages = field.state.meta.errors
    .map(getErrorMessage)
    .filter((m): m is string => Boolean(m));

  const hasError = errorMessages.length > 0;
  const errorIds = hasError ? `${id}-error` : "";

  const contextValue = useMemo(
    () => ({ id, name: field.name, errorIds, hasError, errorMessages }),
    [id, field.name, errorIds, hasError, errorMessages],
  );

  return (
    <FormFieldContext.Provider value={contextValue}>
      <div className="space-y-2">{children}</div>
    </FormFieldContext.Provider>
  );
}

function FormLabel({ className, ...props }: ComponentProps<typeof Label>) {
  const { id, hasError } = useFormFieldContext();

  return (
    <Label
      htmlFor={id}
      data-error={hasError || undefined}
      className={cn("data-[error=true]:text-destructive", className)}
      {...props}
    />
  );
}

function FormControl({ children }: { children: ReactElement<FormControlSlotProps> }) {
  const { id, name, errorIds, hasError } = useFormFieldContext();

  return cloneElement(children, {
    id,
    name,
    "aria-invalid": hasError || undefined,
    "aria-describedby": errorIds || undefined,
  });
}

function FormMessage({ className, ...props }: ComponentProps<"p">) {
  const { errorIds, errorMessages } = useFormFieldContext();

  if (errorMessages.length === 0) {
    return null;
  }

  return (
    <p id={errorIds} className={cn("text-destructive text-xs", className)} role="alert" {...props}>
      {errorMessages[0]}
    </p>
  );
}

export { FormField, FormLabel, FormControl, FormMessage };
