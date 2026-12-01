import { useCallback } from "react";
import type { JSX } from "react";
import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";

import { Button } from "./button";
import { useIsClient } from "./use-is-client";

function ThemeToggle(): JSX.Element {
  const { resolvedTheme, setTheme } = useTheme();

  const isClient = useIsClient();

  const isDark = resolvedTheme === "dark";

  const toggle = useCallback(() => {
    setTheme(isDark ? "light" : "dark");
  }, [isDark, setTheme]);

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Toggle dark mode"
      aria-pressed={isClient ? isDark : undefined}
      onClick={toggle}
    >
      <SunIcon aria-hidden="true" className="hidden dark:block" />
      <MoonIcon aria-hidden="true" className="block dark:hidden" />
    </Button>
  );
}

export { ThemeToggle };
