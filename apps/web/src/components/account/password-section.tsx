import { useCallback, useMemo } from "react";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { type } from "arktype";

import { Button } from "@bun-mono/core-ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bun-mono/core-ui/card";
import { toast } from "@bun-mono/core-ui/toast";
import { client, orpc } from "@/utils/orpc";

import { FormPasswordField } from "../form-field";
import { fieldErrorData } from "./field-error-data";

const currentPasswordValidators = {
  onChange: ({ value }: { value: string }) => (value.length < 1 ? "Required" : undefined),
};

const newPasswordValidators = {
  onChange: ({ value }: { value: string }) =>
    value.length < 8 ? "New password must be at least 8 characters" : undefined,
};

export function PasswordSection() {
  const queryClient = useQueryClient();

  const form = useForm({
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmNewPassword: "",
    },
    onSubmit: async ({ value, formApi }) => {
      try {
        await client.account.changePassword({
          currentPassword: value.currentPassword,
          newPassword: value.newPassword,
        });
        formApi.reset();
        await queryClient.invalidateQueries({
          queryKey: orpc.account.listSessions.queryOptions().queryKey,
        });
        toast.success("Password updated. Other devices have been signed out.");
      } catch (error) {
        if (error instanceof ORPCError) {
          const data = fieldErrorData(error.data);

          if (!(data instanceof type.errors) && data.field === "currentPassword") {
            const message = "Current password is incorrect";
            formApi.setFieldMeta("currentPassword", (prev) => ({
              ...prev,
              errors: [{ message }],
              errorMap: { ...prev.errorMap, onSubmit: message },
            }));

            return;
          }
        }

        const message = error instanceof Error ? error.message : "Failed to change password";
        toast.error(message);
      }
    },
  });

  const handleSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      e.stopPropagation();
      void form.handleSubmit();
    },
    [form],
  );

  const confirmNewPasswordValidators = useMemo(
    () => ({
      onChangeListenTo: ["newPassword"] satisfies Array<"newPassword">,
      onChange: ({
        value,
        fieldApi,
      }: {
        value: string;
        fieldApi: { form: { getFieldValue: (name: "newPassword") => string } };
      }) => {
        if (value.length === 0) {
          return "Required";
        }

        if (value !== fieldApi.form.getFieldValue("newPassword")) {
          return "Passwords do not match";
        }

        return undefined;
      },
    }),
    [],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Password</CardTitle>

        <CardDescription>
          Change your password. All other devices will be signed out.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <form.Field name="currentPassword" validators={currentPasswordValidators}>
            {(field) => (
              <FormPasswordField
                field={field}
                label="Current password"
                autoComplete="current-password"
              />
            )}
          </form.Field>

          <form.Field name="newPassword" validators={newPasswordValidators}>
            {(field) => (
              <FormPasswordField field={field} label="New password" autoComplete="new-password" />
            )}
          </form.Field>

          <form.Field name="confirmNewPassword" validators={confirmNewPasswordValidators}>
            {(field) => (
              <FormPasswordField
                field={field}
                label="Confirm password"
                autoComplete="new-password"
              />
            )}
          </form.Field>

          <form.Subscribe>
            {(state) => (
              <Button
                type="submit"
                focusableWhenDisabled
                disabled={!state.isDirty || !state.canSubmit || state.isSubmitting}
                aria-busy={state.isSubmitting}
              >
                Update password
              </Button>
            )}
          </form.Subscribe>
        </form>
      </CardContent>
    </Card>
  );
}
