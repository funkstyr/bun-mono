import { Field, FieldError, FieldLabel } from "@projects/core-ui/field";
import { Input } from "@projects/core-ui/input";

import { firstStringError } from "./form-utils";

export type NameFieldApi = {
  name: string;
  state: { value: string; meta: { errors: ReadonlyArray<string | null | undefined> } };
  handleBlur: () => void;
  handleChange: (value: string) => void;
};

export function NameTextField({ field }: { field: NameFieldApi }) {
  const errorMsg = firstStringError(field.state.meta.errors);

  return (
    <Field name={field.name} invalid={errorMsg !== undefined}>
      <FieldLabel>Name</FieldLabel>

      <Input
        value={field.state.value}
        onBlur={field.handleBlur}
        onValueChange={field.handleChange}
      />

      {errorMsg === undefined ? null : <FieldError match>{errorMsg}</FieldError>}
    </Field>
  );
}
