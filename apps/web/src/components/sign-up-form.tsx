import { useCallback } from "react";
import { useForm } from "@tanstack/react-form";
import { useNavigate } from "@tanstack/react-router";
import { z } from "zod";

import { validateUsername } from "@projects/api/lib/validate-username";
import { Button } from "@projects/core-ui/button";
import { toast } from "@projects/core-ui/toast";
import { authClient } from "@/lib/auth-client";

import { FormPasswordField, FormTextField } from "./form-field";
import Loader from "./loader";

const usernameMessages: Record<
  Extract<ReturnType<typeof validateUsername>, { ok: false }>["reason"],
  string
> = {
  too_short: "Username must be at least 3 characters",
  too_long: "Username must be at most 30 characters",
  invalid_chars: "Username may only contain letters, numbers, and underscores",
  reserved: "That username is reserved",
};

export default function SignUpForm({ onSwitchToSignIn }: { onSwitchToSignIn: () => void }) {
  const navigate = useNavigate({
    from: "/",
  });

  const { isPending } = authClient.useSession();

  const form = useForm({
    defaultValues: {
      email: "",
      password: "",
      name: "",
      username: "",
    },
    onSubmit: async ({ value, formApi }) => {
      await authClient.signUp.email(
        {
          email: value.email,
          password: value.password,
          name: value.name,
          username: value.username,
          displayUsername: value.username,
        },
        {
          onSuccess: async () => {
            toast.success("Sign up successful");
            await navigate({
              to: "/dashboard",
            });
          },
          onError: (error) => {
            const message = error.error.message || error.error.statusText;
            const lower = message.toLowerCase();

            if (
              lower.includes("username") &&
              (lower.includes("taken") || lower.includes("exist"))
            ) {
              formApi.setFieldMeta("username", (prev) => ({
                ...prev,
                errors: [{ message: "That username is already taken" }],
                errorMap: { ...prev.errorMap, onSubmit: "That username is already taken" },
              }));
            }

            toast.error(message);
          },
        },
      );
    },
    validators: {
      onSubmit: z.object({
        name: z.string().min(2, "Name must be at least 2 characters"),
        email: z.email("Invalid email address"),
        password: z.string().min(8, "Password must be at least 8 characters"),
        username: z.string().superRefine((value, ctx) => {
          const result = validateUsername(value);

          if (!result.ok) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: usernameMessages[result.reason],
            });
          }
        }),
      }),
    },
  });

  const handleFormSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      e.stopPropagation();
      void form.handleSubmit();
    },
    [form],
  );

  if (isPending) {
    return <Loader />;
  }

  return (
    <div className="mx-auto mt-10 w-full max-w-md p-6">
      <h1 className="mb-6 text-center text-3xl font-bold">Create Account</h1>

      <form noValidate onSubmit={handleFormSubmit} className="space-y-4">
        <form.Field name="name">
          {(field) => <FormTextField field={field} label="Name" autoComplete="name" />}
        </form.Field>

        <form.Field name="username">
          {(field) => <FormTextField field={field} label="Username" autoComplete="username" />}
        </form.Field>

        <form.Field name="email">
          {(field) => (
            <FormTextField field={field} label="Email" type="email" autoComplete="email" />
          )}
        </form.Field>

        <form.Field name="password">
          {(field) => (
            <FormPasswordField field={field} label="Password" autoComplete="new-password" />
          )}
        </form.Field>

        <form.Subscribe>
          {(state) => (
            <Button
              type="submit"
              className="w-full"
              focusableWhenDisabled
              disabled={!state.canSubmit || state.isSubmitting}
              aria-busy={state.isSubmitting}
            >
              Sign Up
            </Button>
          )}
        </form.Subscribe>
      </form>

      <div className="mt-4 text-center">
        <Button variant="link" onClick={onSwitchToSignIn}>
          Already have an account? Sign In
        </Button>
      </div>
    </div>
  );
}
