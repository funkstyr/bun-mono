import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Meter, MeterIndicator, MeterTrack } from "./meter";

function indicatorIn(meter: HTMLElement): HTMLElement | null {
  return meter.querySelector('[data-slot="meter-indicator"]');
}

describe("Meter", () => {
  afterEach(() => {
    cleanup();
  });

  it("draws a track filled as far as its value when given no children", () => {
    render(<Meter aria-label="Cards left" value={3} max={12} />);

    const meter = screen.getByRole("meter", { name: "Cards left" });

    expect(meter.getAttribute("aria-valuenow")).toBe("3");
    expect(indicatorIn(meter)?.style.width).toBe("25%");
  });

  it("fills to a given fraction instead of the value", () => {
    render(
      <Meter aria-label="Mining level" value={2} min={1} max={99}>
        <MeterTrack>
          <MeterIndicator fraction={0.426} />
        </MeterTrack>
      </Meter>,
    );

    const meter = screen.getByRole("meter", { name: "Mining level" });

    expect(meter.getAttribute("aria-valuenow")).toBe("2");
    expect(indicatorIn(meter)?.style.width).toBe("43%");
  });
});
