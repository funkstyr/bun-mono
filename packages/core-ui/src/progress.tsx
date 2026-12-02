import type { ComponentProps } from "react";
import {
  Progress as ProgressPrimitive,
  ProgressIndicator as ProgressIndicatorPrimitive,
  ProgressLabel as ProgressLabelPrimitive,
  ProgressTrack as ProgressTrackPrimitive,
  ProgressValue as ProgressValuePrimitive,
} from "@ui-sdk/react/progress";

import { cn } from "./utils";
import type { WithClassName } from "./utils";

function Progress({
  className,
  ...props
}: WithClassName<ComponentProps<typeof ProgressPrimitive>>) {
  return <ProgressPrimitive className={cn("grid gap-1", className)} {...props} />;
}

function ProgressLabel({
  className,
  ...props
}: WithClassName<ComponentProps<typeof ProgressLabelPrimitive>>) {
  return <ProgressLabelPrimitive className={cn("text-xs font-medium", className)} {...props} />;
}

function ProgressValue({
  className,
  ...props
}: WithClassName<ComponentProps<typeof ProgressValuePrimitive>>) {
  return (
    <ProgressValuePrimitive
      className={cn("text-muted-foreground text-xs tabular-nums", className)}
      {...props}
    />
  );
}

function ProgressTrack({
  className,
  ...props
}: WithClassName<ComponentProps<typeof ProgressTrackPrimitive>>) {
  return (
    <ProgressTrackPrimitive
      className={cn("bg-muted relative h-1 overflow-hidden", className)}
      {...props}
    />
  );
}

function ProgressIndicator({
  className,
  ...props
}: WithClassName<ComponentProps<typeof ProgressIndicatorPrimitive>>) {
  return (
    <ProgressIndicatorPrimitive
      className={cn("bg-primary h-full transition-[width]", className)}
      {...props}
    />
  );
}

export { Progress, ProgressIndicator, ProgressLabel, ProgressTrack, ProgressValue };
