import { createContext, use, useMemo } from "react";
import type { ComponentProps, ReactNode } from "react";
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose as DrawerClosePrimitive,
  DrawerContent as DrawerContentPrimitive,
  DrawerDescription as DrawerDescriptionPrimitive,
  DrawerHandle,
  DrawerTitle as DrawerTitlePrimitive,
  DrawerTrigger as DrawerTriggerPrimitive,
} from "@ui-sdk/react/drawer";
import type { SnapPoint } from "@ui-sdk/react/drawer";
import { XIcon } from "lucide-react";

import { buttonVariants, sdkStateClassName } from "./button-variants";
import type { ButtonVariantProps } from "./button-variants";
import { cn } from "./utils";
import type { WithClassName, WithStaticChildren } from "./utils";

// Where a sheet can rest: its own height (up to nearly the full screen), half the screen, or
// nearly all of it. A sheet with more than one opens at the first and drags between them.
export type SheetHeight = "content" | "half" | "full";

const SNAP_POINTS: Record<SheetHeight, SnapPoint> = { content: "content", half: 0.5, full: 1 };

const DEFAULT_HEIGHTS: ReadonlyArray<SheetHeight> = ["content"];

type SheetSettings = { modal: boolean; resizable: boolean; full: boolean };

const SheetSettingsContext = createContext<SheetSettings>({
  modal: true,
  resizable: false,
  full: false,
});

type DrawerProps = ComponentProps<typeof Drawer>;

type SheetProps = Pick<
  DrawerProps,
  "open" | "defaultOpen" | "onOpenChange" | "onOpenChangeComplete" | "dismissible"
> & {
  children?: ReactNode;
  // Resting heights, smallest first. Default: the sheet's own height.
  heights?: ReadonlyArray<SheetHeight> | undefined;
  // `true` (default): the page behind is dimmed and inert and focus stays in the sheet.
  // `false`: the page stays usable (no dim, no inert page, no focus trap), and a press on it
  // doesn't close the sheet; it closes from its Close button, Escape or a swipe down.
  modal?: boolean | undefined;
  // Whether a press outside the sheet closes it. Default: only a modal sheet's. A non-modal sheet
  // that turns it on can still keep a press on part of the page from closing it, with
  // `details.cancel()` in `onOpenChange` (reason `outside-press`).
  closeOnOutsidePress?: boolean | undefined;
};

// A bottom sheet: ui-sdk's Drawer, the dialog that slides up from an edge. It shares Dialog's focus
// and dismissal (focus moves in and returns to the trigger, Escape, a press outside a modal sheet)
// and adds a swipe down to close and dragging between `heights`. ui-sdk moves the sheet itself,
// following the finger, and fades it instead under reduced motion.
function Sheet({
  children,
  heights = DEFAULT_HEIGHTS,
  modal = true,
  closeOnOutsidePress = modal,
  ...props
}: SheetProps) {
  const resizable = heights.length > 1;
  const full = heights.includes("full");

  const settings = useMemo<SheetSettings>(
    () => ({ modal, resizable, full }),
    [modal, resizable, full],
  );

  const snapPoints = useMemo(() => heights.map((height) => SNAP_POINTS[height]), [heights]);

  return (
    <Drawer
      {...props}
      closeOnOutsidePress={closeOnOutsidePress}
      driver="pointer"
      modal={modal}
      snapPoints={snapPoints}
    >
      <SheetSettingsContext value={settings}>{children}</SheetSettingsContext>
    </Drawer>
  );
}

function SheetTrigger({
  className,
  variant = "default",
  size = "default",
  ...props
}: WithClassName<ComponentProps<typeof DrawerTriggerPrimitive>> & ButtonVariantProps) {
  return (
    <DrawerTriggerPrimitive
      className={cn(buttonVariants({ variant, size }), sdkStateClassName, className)}
      {...props}
    />
  );
}

function SheetGrip({ resizable }: { resizable: boolean }) {
  const bar = <span className="bg-muted-foreground/40 block h-1 w-10 rounded-full" />;

  // A resizable sheet's grip is a button (press for the next height; arrows, Home and End step);
  // a 44px-tall strip so it's a full-size target. One height: a decorative bar.
  if (resizable) {
    return (
      <DrawerHandle
        aria-label="Resize"
        className="mx-auto flex h-6 w-24 shrink-0 cursor-grab touch-none items-center justify-center outline-none focus-visible:ring-1 pointer-coarse:h-11"
      >
        {bar}
      </DrawerHandle>
    );
  }

  return (
    <div aria-hidden="true" className="flex h-6 shrink-0 items-center justify-center">
      {bar}
    </div>
  );
}

function SheetContent({
  className,
  children,
  showClose = true,
  ...props
}: WithStaticChildren<ComponentProps<typeof DrawerContentPrimitive>> & { showClose?: boolean }) {
  const { modal, resizable, full } = use(SheetSettingsContext);

  return (
    <>
      {modal ? (
        <DrawerBackdrop className="fixed inset-0 m-0 size-auto border-0 bg-black/50 p-0" />
      ) : null}

      <DrawerContentPrimitive
        className={cn(
          "bg-card text-card-foreground ring-foreground/10 relative mx-auto flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] ring-1",
          full && "h-[calc(100dvh-2rem)]",
          className,
        )}
        {...props}
      >
        <SheetGrip resizable={resizable} />

        {children}

        {showClose ? (
          <DrawerClosePrimitive
            aria-label="Close"
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 absolute top-3 right-3 inline-flex size-6 items-center justify-center rounded-none outline-none focus-visible:ring-1 pointer-coarse:top-1 pointer-coarse:right-1"
          >
            <XIcon aria-hidden="true" className="size-4" />
          </DrawerClosePrimitive>
        ) : null}
      </DrawerContentPrimitive>
    </>
  );
}

function SheetHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-col gap-1 pr-8 text-left pointer-coarse:pr-10", className)}
      {...props}
    />
  );
}

// The part that scrolls. A drag down scrolls it back to its top first, then moves the sheet, so
// reading never closes the sheet by accident. When it can scroll past its height, give it a name
// (`aria-label`) and `tabIndex={0}`, so it's a region a keyboard can scroll.
function SheetBody({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn("-mx-4 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4", className)}
      {...props}
    />
  );
}

function SheetTitle({
  className,
  ...props
}: WithClassName<ComponentProps<typeof DrawerTitlePrimitive>>) {
  return <DrawerTitlePrimitive className={cn("text-sm font-medium", className)} {...props} />;
}

function SheetDescription({
  className,
  ...props
}: WithClassName<ComponentProps<typeof DrawerDescriptionPrimitive>>) {
  return (
    <DrawerDescriptionPrimitive
      className={cn("text-muted-foreground text-xs/relaxed", className)}
      {...props}
    />
  );
}

function SheetClose({
  className,
  variant = "outline",
  size = "default",
  ...props
}: WithClassName<ComponentProps<typeof DrawerClosePrimitive>> & ButtonVariantProps) {
  return (
    <DrawerClosePrimitive
      className={cn(buttonVariants({ variant, size }), sdkStateClassName, className)}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
};
