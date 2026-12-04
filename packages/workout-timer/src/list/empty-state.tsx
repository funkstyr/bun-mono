import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { Card } from "@projects/core-ui/card";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  steps?: ReadonlyArray<string>;
  // The action that fills the tab.
  children: ReactNode;
};

// An empty library tab: the icon disc, title and one line the other games' empty states use,
// optional numbered steps, and (as children) the action that fills it.
export function EmptyState({ icon: Icon, title, description, steps, children }: EmptyStateProps) {
  return (
    <Card className="items-center gap-3 px-4 py-10 text-center">
      <span className="bg-primary/10 text-primary grid size-12 place-items-center rounded-full">
        <Icon aria-hidden="true" className="size-6" />
      </span>

      <p className="text-sm font-medium">{title}</p>

      <p className="text-muted-foreground max-w-xs text-sm">{description}</p>

      {steps === undefined ? null : (
        <ol
          aria-label="How it works"
          className="text-muted-foreground flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs"
        >
          {steps.map((step, index) => (
            <li key={step} className="flex items-center gap-1.5">
              <span className="bg-muted text-foreground grid size-5 place-items-center rounded-full text-[0.65rem] font-semibold">
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      )}

      <div className="pt-1">{children}</div>
    </Card>
  );
}
