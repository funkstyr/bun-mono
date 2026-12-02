import { useCallback } from "react";

import { Field, FieldError, FieldLabel } from "@bun-mono/core-ui/field";
import { Input } from "@bun-mono/core-ui/input";
import { PasswordInput } from "@bun-mono/core-ui/password-input";

type FieldErrorValue = { message?: string } | string | undefined;

type StringField = {
  name: string;
  state: { value: string; meta: { errors: Array<FieldErrorValue> } };
  handleBlur: () => void;
  handleChange: (value: string) => void;
};

function firstErrorMessage(errors: Array<FieldErrorValue>): string | undefined {
  for (const error of errors) {
    const message = error instanceof Object ? error.message : error;

    if (message) {
      return message;
    }
  }

  return undefined;
}

function FormField({
  field,
  label,
  children,
}: {
  field: StringField;
  label: string;
  children: React.ReactNode;
}) {
  const message = firstErrorMessage(field.state.meta.errors);

  return (
    <Field name={field.name} invalid={message !== undefined}>
      <FieldLabel>{label}</FieldLabel>

      {children}

      {message === undefined ? null : <FieldError match>{message}</FieldError>}
    </Field>
  );
}

export function FormTextField({
  field,
  label,
  type = "text",
  autoComplete,
}: {
  field: StringField;
  label: string;
  type?: "text" | "email";
  autoComplete?: "name" | "username" | "email";
}) {
  const onValueChange = useCallback((value: string) => field.handleChange(value), [field]);

  return (
    <FormField field={field} label={label}>
      <Input
        type={type}
        autoComplete={autoComplete}
        value={field.state.value}
        onBlur={field.handleBlur}
        onValueChange={onValueChange}
      />
    </FormField>
  );
}

export function FormPasswordField({
  field,
  label,
  autoComplete,
}: {
  field: StringField;
  label: string;
  autoComplete: "current-password" | "new-password";
}) {
  const onValueChange = useCallback((value: string) => field.handleChange(value), [field]);

  return (
    <FormField field={field} label={label}>
      <PasswordInput
        autoComplete={autoComplete}
        value={field.state.value}
        onBlur={field.handleBlur}
        onValueChange={onValueChange}
      />
    </FormField>
  );
}
