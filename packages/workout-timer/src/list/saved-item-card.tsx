import type { ReactNode } from "react";
import { MoreVerticalIcon, PlayIcon } from "lucide-react";

import { Button } from "@projects/core-ui/button";
import { Card, CardTitle } from "@projects/core-ui/card";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@projects/core-ui/menu";

export type SavedItemCardProps = {
  name: string;
  children: ReactNode;
  onStart: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

export function SavedItemCard({
  name,
  children,
  onStart,
  onEdit,
  onDuplicate,
  onDelete,
}: SavedItemCardProps) {
  return (
    <Card className="hover:ring-primary/40 focus-within:ring-ring relative flex-row items-center gap-3 px-4 transition-shadow focus-within:ring-2">
      <div className="min-w-0 flex-1 space-y-1">
        <CardTitle className="truncate text-base">{name}</CardTitle>

        {children}
      </div>

      {/* The Start button's hit area stretches over the whole card, so tapping anywhere starts it. */}
      <Button
        size="sm"
        onClick={onStart}
        aria-label={`Start ${name}`}
        className="after:absolute after:inset-0 focus-visible:ring-0"
      >
        <PlayIcon aria-hidden="true" />
        Start
      </Button>

      <div className="relative z-10">
        <Menu>
          <MenuTrigger variant="ghost" size="icon-sm" aria-label={`More actions for ${name}`}>
            <MoreVerticalIcon aria-hidden="true" />
          </MenuTrigger>

          <MenuContent>
            <MenuItem onSelect={onEdit}>Edit</MenuItem>
            <MenuItem onSelect={onDuplicate}>Duplicate</MenuItem>
            <MenuItem destructive data-agent-confirm={`Deletes ${name}`} onSelect={onDelete}>
              Delete
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>
    </Card>
  );
}
