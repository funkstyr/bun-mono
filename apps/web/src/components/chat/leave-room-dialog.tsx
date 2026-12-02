import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@bun-mono/core-ui/alert-dialog";

type Props = {
  onLeave: () => Promise<void>;
};

// A rejected `onLeave` keeps the dialog open, so the caller toasts the reason.
export function LeaveRoomDialog({ onLeave }: Props): React.ReactElement {
  return (
    <AlertDialog pendingAnnouncement="Leaving room">
      <AlertDialogTrigger variant="outline" size="sm">
        Leave Room
      </AlertDialogTrigger>

      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave this Room?</AlertDialogTitle>

          <AlertDialogDescription>
            Your slot will be released immediately and another User can take it.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogClose>Cancel</AlertDialogClose>

          <AlertDialogClose variant="default" value="confirm" action={onLeave}>
            Leave Room
          </AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
