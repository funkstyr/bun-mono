import { useCallback } from "react";
import { useTheme } from "next-themes";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@projects/core-ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@projects/core-ui/select";
import { useIsClient } from "@projects/core-ui/use-is-client";

const OPTIONS = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

export function ThemeSection() {
  const { theme, setTheme } = useTheme();

  // next-themes only knows the stored theme on the client; render the
  // server-safe default until then so hydration matches.
  const isClient = useIsClient();

  const handleValueChange = useCallback(
    (value: string | null) => {
      if (value === null) {
        return;
      }

      setTheme(value);
    },
    [setTheme],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Theme</CardTitle>

        <CardDescription>Choose how the app looks on this device.</CardDescription>
      </CardHeader>

      <CardContent>
        <Select
          items={OPTIONS}
          value={isClient ? (theme ?? "system") : "system"}
          onValueChange={handleValueChange}
        >
          <SelectLabel className="sr-only">Theme</SelectLabel>

          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>

          <SelectContent>
            {OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardContent>
    </Card>
  );
}
