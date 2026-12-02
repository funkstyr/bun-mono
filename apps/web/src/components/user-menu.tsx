import { useCallback } from "react";
import { Link, useNavigate } from "@tanstack/react-router";

import { buttonVariants } from "@projects/core-ui/button-variants";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@projects/core-ui/menu";
import { Skeleton } from "@projects/core-ui/skeleton";
import { toast } from "@projects/core-ui/toast";
import { authClient } from "@/lib/auth-client";

export default function UserMenu() {
  const navigate = useNavigate();

  const { data: session, isPending } = authClient.useSession();

  const goAccount = useCallback(() => {
    void navigate({ to: "/account" });
  }, [navigate]);

  // Returning the promise keeps the item pending; a rejection keeps the menu open.
  const signOut = useCallback(async () => {
    const { error } = await authClient.signOut();

    if (error) {
      toast.error(error.message ?? "Failed to sign out");

      throw new Error(error.message);
    }

    await navigate({ to: "/" });
  }, [navigate]);

  if (isPending) {
    return <Skeleton className="h-9 w-24" />;
  }

  if (!session) {
    return (
      <Link to="/login" className={buttonVariants({ variant: "outline" })}>
        Sign In
      </Link>
    );
  }

  return (
    <Menu>
      <MenuTrigger aria-label={`Account menu for ${session.user.name}`}>
        {session.user.name}
      </MenuTrigger>

      <MenuContent className="bg-card">
        <MenuGroup>
          <MenuGroupLabel>{session.user.email}</MenuGroupLabel>
          <MenuSeparator />
          <MenuItem onSelect={goAccount}>Account</MenuItem>
          <MenuItem
            destructive
            data-agent-confirm="Signs you out on this device"
            onSelect={signOut}
          >
            Sign out
          </MenuItem>
        </MenuGroup>
      </MenuContent>
    </Menu>
  );
}
