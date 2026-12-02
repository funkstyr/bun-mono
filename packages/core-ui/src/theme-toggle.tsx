import { useCallback } from "react";
import type { JSX } from "react";
import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";

import { Toggle } from "./toggle";
import { useIsClient } from "./use-is-client";

function ThemeToggle(): JSX.Element {
  const { resolvedTheme, setTheme } = useTheme();

  const isClient = useIsClient();

  const onPressedChange = useCallback(
    (pressed: boolean) => setTheme(pressed ? "dark" : "light"),
    [setTheme],
  );

  return (
    <Toggle
      aria-label="Dark mode"
      pressed={isClient && resolvedTheme === "dark"}
      onPressedChange={onPressedChange}
    >
      <SunIcon aria-hidden="true" className="hidden dark:block" />
      <MoonIcon aria-hidden="true" className="block dark:hidden" />
    </Toggle>
  );
}

export { ThemeToggle };
