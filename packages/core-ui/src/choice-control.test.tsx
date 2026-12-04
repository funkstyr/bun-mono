import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ChoiceControl } from "./choice-control";

type Speed = "slow" | "fast";

const SPEEDS = [
  { value: "slow", label: "Slow" },
  { value: "fast", label: "Fast" },
] as const satisfies ReadonlyArray<{ value: Speed; label: string }>;

describe("ChoiceControl", () => {
  afterEach(() => {
    cleanup();
  });

  it("checks the option matching its value", () => {
    render(
      <ChoiceControl
        aria-label="Speed"
        options={SPEEDS}
        value="fast"
        onChange={vi.fn<() => void>()}
      />,
    );

    expect(screen.getByRole("radio", { name: "Fast" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "Slow" }).getAttribute("aria-checked")).toBe("false");
  });

  it("reports the picked option's typed value", () => {
    const onChange = vi.fn<(next: Speed) => void>();
    render(<ChoiceControl aria-label="Speed" options={SPEEDS} value="fast" onChange={onChange} />);

    fireEvent.click(screen.getByRole("radio", { name: "Slow" }));

    expect(onChange).toHaveBeenCalledWith("slow");
  });

  it("is read-only without an onChange", () => {
    render(<ChoiceControl aria-label="Speed" options={SPEEDS} value="fast" />);

    expect(screen.getByRole("radiogroup", { name: "Speed" }).getAttribute("aria-readonly")).toBe(
      "true",
    );
  });
});
