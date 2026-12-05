import type { JSX } from "react";

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@projects/core-ui/alert-dialog";

type CloseRoomDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseRoom: () => void;
};

// The host ends the Room for everyone, after confirming it from the Game actions menu's
// Close Room: it can't reopen.
export function CloseRoomDialog({
  open,
  onOpenChange,
  onCloseRoom,
}: CloseRoomDialogProps): JSX.Element {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Close this Room?</AlertDialogTitle>

          <AlertDialogDescription>
            {
              "The Game stops for everyone, and each person here sees their session summary. The Room can't be opened again."
            }
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogClose>Keep playing</AlertDialogClose>

          <AlertDialogClose variant="default" value="confirm" action={onCloseRoom}>
            Close it
          </AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
