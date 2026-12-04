import type { JSX } from "react";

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

type CloseRoomButtonProps = { onCloseRoom: () => void };

// The host ends the Room for everyone, after confirming: it can't reopen.
export function CloseRoomButton({ onCloseRoom }: CloseRoomButtonProps): JSX.Element {
  return (
    <AlertDialog>
      <AlertDialogTrigger variant="outline" size="sm">
        Close Room
      </AlertDialogTrigger>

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
