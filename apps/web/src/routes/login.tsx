import { useCallback, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { type } from "arktype";

import SignInForm from "@/components/sign-in-form";
import SignUpForm from "@/components/sign-up-form";

import { loginSearchSchema } from "./-login-search";
import type { LoginSearch } from "./-login-search";

export const Route = createFileRoute("/login")({
  component: RouteComponent,
  validateSearch: (search): LoginSearch => {
    const parsed = loginSearchSchema(search);

    return parsed instanceof type.errors ? {} : parsed;
  },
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
