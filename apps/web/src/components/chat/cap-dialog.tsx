import { useCallback } from "react";

import { Button } from "@bun-mono/core-ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bun-mono/core-ui/dialog";

type CappedMembership = {
  slug: string;
  name: string | null;
  lastEventAt: number | null;
};

export type CapErrorData = { memberships: Array<CappedMembership>; cap: number };

type CapDialogProps = {
  data: CapErrorData | null;
  onOpenChange: (next: boolean) => void;
  onLeave: (slug: string) => void;
  leavingSlug: string | null;
};

export function CapDialog({
  data,
  onOpenChange,
  onLeave,
  leavingSlug,
}: CapDialogProps): React.ReactElement {
  const cap = data?.cap ?? 10;

  return (
    <Dialog open={data !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>You&apos;re already a Member of {cap} Rooms</DialogTitle>

          <DialogDescription>
            Leave one below to free up a slot, then try creating again. You can be a Member of up to{" "}
            {cap} Rooms at once.
          </DialogDescription>
        </DialogHeader>

        <ul className="max-h-80 space-y-2 overflow-y-auto">
          {(data?.memberships ?? []).map((m) => (
            <CapMembershipRow
              key={m.slug}
              membership={m}
              onLeave={onLeave}
              leaving={leavingSlug === m.slug}
            />
          ))}
        </ul>

        <DialogFooter>
          <DialogClose>Close</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type CapMembershipRowProps = {
  membership: CappedMembership;
  onLeave: (slug: string) => void;
  leaving: boolean;
};

function CapMembershipRow({
  membership,
  onLeave,
  leaving,
}: CapMembershipRowProps): React.ReactElement {
  const handleClick = useCallback(() => onLeave(membership.slug), [onLeave, membership.slug]);

  const name = membership.name ?? `Room ${membership.slug.slice(0, 6)}`;

  return (
    <li className="flex items-center justify-between gap-3 rounded-none border px-3 py-2">
      <div className="min-w-0">
        <div className="truncate font-medium">{name}</div>

        <div className="text-muted-foreground text-xs">
          {membership.lastEventAt === null
            ? "no activity yet"
            : `last active ${new Date(membership.lastEventAt).toLocaleString()}`}
        </div>
      </div>

      <Button
        variant="outline"
        size="sm"
        aria-label={`Leave ${name}`}
        aria-busy={leaving}
        focusableWhenDisabled
        disabled={leaving}
        onClick={handleClick}
      >
        Leave
      </Button>
    </li>
  );
}
