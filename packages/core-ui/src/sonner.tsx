import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import type { ToasterProps } from "sonner";
import { Toaster as Sonner } from "sonner";

const toasterIcons = {
  success: <CircleCheckIcon className="size-4" />,
  info: <InfoIcon className="size-4" />,
  warning: <TriangleAlertIcon className="size-4" />,
  error: <OctagonXIcon className="size-4" />,
  loading: <Loader2Icon className="size-4 animate-spin" />,
};

type ToasterTheme = NonNullable<ToasterProps["theme"]>;

type CssVariables = React.CSSProperties & Record<`--${string}`, string>;

const toasterStyle: CssVariables = {
  "--normal-bg": "var(--popover)",
  "--normal-text": "var(--popover-foreground)",
  "--normal-border": "var(--border)",
  "--border-radius": "var(--radius)",
};

const toasterToastOptions = {
  classNames: {
    toast: "cn-toast",
  },
};

function toToasterTheme(theme: string | undefined): ToasterTheme {
  if (theme === "light" || theme === "dark") {
    return theme;
  }

  return "system";
}

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme } = useTheme();

  return (
    <Sonner
      theme={toToasterTheme(theme)}
      className="toaster group"
      icons={toasterIcons}
      style={toasterStyle}
      toastOptions={toasterToastOptions}
      {...props}
    />
  );
};

export { Toaster };
