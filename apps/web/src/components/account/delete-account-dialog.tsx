import { useCallback, useState } from "react";
import { useNavigate } from "@tanstack/react-router";

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@projects/core-ui/alert-dialog";
import { Field, FieldLabel } from "@projects/core-ui/field";
import { Input } from "@projects/core-ui/input";
import { toast } from "@projects/core-ui/toast";
import { authClient } from "@/lib/auth-client";
import { client } from "@/utils/orpc";

export function DeleteAccountDialog({
  username,
  displayUsername,
}: {
  username: string;
  displayUsername: string;
}) {
  const navigate = useNavigate();

  const [confirmation, setConfirmation] = useState("");

  const matches = confirmation.trim().toLowerCase() === username.toLowerCase();

  const onOpenChange = useCallback((open: boolean) => {
    if (!open) {
      setConfirmation("");
    }
  }, []);

  // A rejection keeps the dialog open; the toast says why.
  const deleteAccount = useCallback(async () => {
    try {
      await client.account.deleteAccount({ confirmation });
      await authClient.signOut();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete account");

      throw error;
    }

    toast.success("Account deleted");
    await navigate({ to: "/" });
  }, [confirmation, navigate]);

  return (
    <AlertDialog onOpenChange={onOpenChange} pendingAnnouncement="Deleting account">
      <AlertDialogTrigger variant="destructive" size="sm">
        Delete account
      </AlertDialogTrigger>

      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete your account?</AlertDialogTitle>

          <AlertDialogDescription>
            This is permanent. Your account, sessions, and data will be removed and cannot be
            recovered.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <Field>
          <FieldLabel>
            Type your username <span className="font-mono">{displayUsername}</span> to confirm
          </FieldLabel>

          <Input autoComplete="off" value={confirmation} onValueChange={setConfirmation} />
        </Field>

        <AlertDialogFooter>
          <AlertDialogClose size="sm">Cancel</AlertDialogClose>

          <AlertDialogClose
            variant="destructive"
            size="sm"
            value="confirm"
            disabled={!matches}
            action={deleteAccount}
            data-agent-confirm="Permanently deletes this account and all its data"
          >
            Delete my account
          </AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
