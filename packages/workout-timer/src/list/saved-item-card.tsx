import type { ReactNode } from "react";
import { MoreVerticalIcon } from "lucide-react";

import { Button } from "@bun-mono/core-ui/button";
import { Card, CardContent, CardTitle } from "@bun-mono/core-ui/card";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@bun-mono/core-ui/menu";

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
    <Card className="hover:bg-accent/40 focus-within:ring-ring relative transition-colors focus-within:ring-2">
      <Button
        variant="ghost"
        onClick={onStart}
        aria-label={`Start ${name}`}
        className="block h-auto w-full p-0 text-left font-normal whitespace-normal hover:bg-transparent focus-visible:ring-0"
      >
        <CardContent className="space-y-1 pr-10">
          <CardTitle className="text-base">{name}</CardTitle>

          {children}
        </CardContent>
      </Button>

      <div className="absolute top-2 right-2">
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
