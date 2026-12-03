import { describe, expect, it } from "vitest";

import { archiveDays } from "./archive-days";

describe("archiveDays", () => {
  it("lists each UTC day from first to last as a key path", () => {
    expect(archiveDays("2026-11-30", "2026-12-02")).toEqual([
      "2026/11/30",
      "2026/12/01",
      "2026/12/02",
    ]);
  });

  it("is empty for a backwards range or a bad date", () => {
    expect(archiveDays("2026-12-02", "2026-12-01")).toEqual([]);
    expect(archiveDays("yesterday", "2026-12-01")).toEqual([]);
  });
});
