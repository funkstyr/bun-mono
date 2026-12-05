import { useCallback } from "react";
import { useForm } from "@tanstack/react-form";
import { useNavigate } from "@tanstack/react-router";
import { z } from "zod";

import { Button } from "@projects/core-ui/button";
import { toast } from "@projects/core-ui/toast";
import { authClient } from "@/lib/auth-client";

import { FormPasswordField, FormTextField } from "./form-field";
import Loader from "./loader";

export default function SignInForm({
  onSwitchToSignUp,
  redirectTo,
}: {
  onSwitchToSignUp: () => void;
  redirectTo?: string;
}) {
  const navigate = useNavigate({
    from: "/",
  });

  const { isPending } = authClient.useSession();

  const form = useForm({
    defaultValues: {
      identifier: "",
      password: "",
    },
    onSubmit: async ({ value }) => {
      const isEmail = value.identifier.includes("@");

      const callbacks = {
        onSuccess: async () => {
          toast.success("Sign in successful");
          // `redirectTo` is validated at the route layer to be a same-origin
          // path (starts with "/"). Falls back to /dashboard.
          await navigate(redirectTo ? { to: redirectTo } : { to: "/dashboard" });
        },
        onError: (error: { error: { message?: string; statusText?: string } }) => {
          toast.error(error.error.message || error.error.statusText);
        },
      };

      if (isEmail) {
        await authClient.signIn.email(
          {
            email: value.identifier,
            password: value.password,
          },
          callbacks,
        );
      } else {
        await authClient.signIn.username(
          {
            username: value.identifier,
            password: value.password,
          },
          callbacks,
        );
      }
    },
    validators: {
      onSubmit: z.object({
        identifier: z.string().min(1, "Email or username is required"),
        password: z.string().min(8, "Password must be at least 8 characters"),
      }),
    },
  });

  const handleFormSubmit = useCallback(
    (e: React.SubmitEvent<HTMLFormElement>) => {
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
      <h1 className="mb-6 text-center text-3xl font-bold">Welcome Back</h1>

      <form noValidate onSubmit={handleFormSubmit} className="space-y-4">
        <form.Field name="identifier">
          {(field) => (
            <FormTextField field={field} label="Email or username" autoComplete="username" />
          )}
        </form.Field>

        <form.Field name="password">
          {(field) => (
            <FormPasswordField field={field} label="Password" autoComplete="current-password" />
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
              Sign In
            </Button>
          )}
        </form.Subscribe>
      </form>

      <div className="mt-4 text-center">
        <Button variant="link" onClick={onSwitchToSignUp}>
          Need an account? Sign Up
        </Button>
      </div>
    </div>
  );
}
