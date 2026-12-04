import { useCallback, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

import SignInForm from "@/components/sign-in-form";
import SignUpForm from "@/components/sign-up-form";

import { loginSearchSchema } from "./-login-search";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Sign in" }] }),
  component: RouteComponent,
  // A Standard Schema: the schema drops an unusable `redirect`, never rejects.
  validateSearch: loginSearchSchema,
});

function RouteComponent() {
  const search = Route.useSearch();
  const [showSignIn, setShowSignIn] = useState(true);

  const switchToSignUp = useCallback(() => setShowSignIn(false), []);

  const switchToSignIn = useCallback(() => setShowSignIn(true), []);

  return showSignIn ? (
    <SignInForm
      onSwitchToSignUp={switchToSignUp}
      {...(search.redirect === undefined ? {} : { redirectTo: search.redirect })}
    />
  ) : (
    <SignUpForm onSwitchToSignIn={switchToSignIn} />
  );
}
