import { useCallback } from "react";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";

import { validateUsername } from "@projects/api/lib/validate-username";
import { Button } from "@projects/core-ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@projects/core-ui/card";
import { toast } from "@projects/core-ui/toast";
import { authClient } from "@/lib/auth-client";
import { client } from "@/utils/orpc";

import { FormTextField } from "../form-field";
import { isFieldError } from "./field-error-data";

const nameValidators = {
  onChange: ({ value }: { value: string }) =>
    value.trim().length < 2 ? "Name must be at least 2 characters" : undefined,
};

const usernameValidators = {
  onChange: ({ value }: { value: string }) => {
    const result = validateUsername(value);

    if (!result.ok) {
      return usernameMessages[result.reason];
    }

    return undefined;
  },
};

type UsernameReason = Extract<ReturnType<typeof validateUsername>, { ok: false }>["reason"];

const usernameMessages: Record<UsernameReason, string> = {
  too_short: "Username must be at least 3 characters",
  too_long: "Username must be at most 30 characters",
  invalid_chars: "Username may only contain letters, numbers, and underscores",
  reserved: "That username is reserved",
};

function isUsernameReason(reason: string): reason is UsernameReason {
  return Object.hasOwn(usernameMessages, reason);
}

type ProfileUser = {
  name?: string | null | undefined;
  displayUsername?: string | null | undefined;
  username?: string | null | undefined;
};

export function ProfileSection({ user }: { user: ProfileUser }) {
  const initial = {
    name: user.name ?? "",
    username: user.displayUsername ?? user.username ?? "",
  };

  // Refetching through the store (not a detached getSession) updates every
  // useSession reader, like the header's user menu.
  const { refetch: refetchSession } = authClient.useSession();

  const form = useForm({
    defaultValues: initial,
    onSubmit: async ({ value, formApi }) => {
      try {
        await client.account.updateProfile(value);
        // Keep the mount-time defaults: the session refetch below re-renders
        // this form, and useForm treats changed defaults on an untouched form
        // as new values, which would put the stale `user` back in the inputs.
        formApi.reset(value, { keepDefaultValues: true });
        toast.success("Profile updated");
        await refetchSession({ query: { disableCookieCache: true } });
      } catch (error) {
        if (error instanceof ORPCError) {
          if (isFieldError(error.data) && error.data.field === "username") {
            const { reason } = error.data;

            const message =
              reason === "taken"
                ? "That username is already taken"
                : reason !== undefined && isUsernameReason(reason)
                  ? usernameMessages[reason]
                  : error.message;

            formApi.setFieldMeta("username", (prev) => ({
              ...prev,
              errors: [{ message }],
              errorMap: { ...prev.errorMap, onSubmit: message },
            }));

            return;
          }
        }

        const message = error instanceof Error ? error.message : "Failed to update profile";
        toast.error(message);
      }
    },
  });

  const handleSubmit = useCallback(
    (e: React.SubmitEvent<HTMLFormElement>) => {
      e.preventDefault();
      e.stopPropagation();
      void form.handleSubmit();
    },
    [form],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile</CardTitle>

        <CardDescription>Update your display name and username.</CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <form.Field name="name" validators={nameValidators}>
            {(field) => <FormTextField field={field} label="Name" />}
          </form.Field>

          <form.Field name="username" validators={usernameValidators}>
            {(field) => <FormTextField field={field} label="Username" />}
          </form.Field>

          <form.Subscribe>
            {(state) => (
              <Button
                type="submit"
                focusableWhenDisabled
                disabled={!state.isDirty || !state.canSubmit || state.isSubmitting}
                aria-busy={state.isSubmitting}
              >
                Save profile
              </Button>
            )}
          </form.Subscribe>
        </form>
      </CardContent>
    </Card>
  );
}
