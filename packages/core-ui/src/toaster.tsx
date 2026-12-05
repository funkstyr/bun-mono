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
import { useMediaQuery } from "./use-media-query";
import { cn } from "./utils";

// Tailwind's `sm`: below it, toasts drop from the top, under a game header's bar.
const PHONE = "(max-width: 639.98px)";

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

// The toast stack: bottom right on wider screens; on a phone across the top, just under the
// header bar, so it never covers the bottom of the screen (a game's hand and buttons).
function Toaster(): JSX.Element {
  const phone = useMediaQuery(PHONE);

  return (
    <ToastRegion
      side={phone ? "top" : "bottom"}
      align={phone ? "center" : "end"}
      className={cn("fixed z-50", phone ? "inset-x-4 top-16" : "right-4 bottom-4 w-89")}
    >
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
