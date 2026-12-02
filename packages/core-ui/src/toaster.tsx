import type { JSX } from "react";
import { Toast, ToastAction, ToastDescription, ToastRegion, ToastTitle } from "@ui-sdk/react/toast";
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";

import { buttonVariants, sdkStateClassName } from "./button-variants";
import { cn } from "./utils";

const typeIcons = {
  success: (
    <CircleCheckIcon aria-hidden="true" className="text-emerald-600 dark:text-emerald-400" />
  ),
  info: <InfoIcon aria-hidden="true" className="text-sky-600 dark:text-sky-400" />,
  warning: <TriangleAlertIcon aria-hidden="true" className="text-amber-600 dark:text-amber-400" />,
  error: <OctagonXIcon aria-hidden="true" className="text-destructive" />,
  loading: <Loader2Icon aria-hidden="true" className="animate-spin" />,
  default: null,
};

function Toaster(): JSX.Element {
  return (
    <ToastRegion side="bottom" align="end" className="fixed right-4 bottom-4 z-50 w-89">
      {(item) => (
        <Toast className="bg-popover text-popover-foreground ring-foreground/10 flex items-start gap-2 rounded-none p-3 text-xs shadow-md ring-1 [&_svg]:mt-px [&_svg]:size-4 [&_svg]:shrink-0">
          {typeIcons[item.type]}

          <div className="grid min-w-0 flex-1 gap-0.5">
            <ToastTitle className="font-medium" />

            <ToastDescription className="text-muted-foreground" />
          </div>

          {item.action ? (
            <ToastAction
              className={cn(buttonVariants({ variant: "outline", size: "xs" }), sdkStateClassName)}
            />
          ) : null}
        </Toast>
      )}
    </ToastRegion>
  );
}

export { Toaster };
