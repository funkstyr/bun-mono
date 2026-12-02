import type { ComponentProps } from "react";
import { Listbox, ListboxItem as ListboxItemPrimitive } from "@ui-sdk/react/listbox";

import { cn } from "./utils";
import type { WithStaticChildren } from "./utils";

// `Listbox` is re-exported as is: it's generic over its value, which a wrapper's props would erase.
// Items are unstyled beyond focus: callers draw them from `data-selected`, `data-disabled`.
function ListboxItem({
  className,
  ...props
}: WithStaticChildren<ComponentProps<typeof ListboxItemPrimitive>>) {
  return (
    <ListboxItemPrimitive
      className={cn(
        "focus-visible:ring-ring/50 cursor-pointer outline-none focus-visible:ring-2 data-disabled:cursor-not-allowed",
        className,
      )}
      {...props}
    />
  );
}

export { Listbox, ListboxItem };
