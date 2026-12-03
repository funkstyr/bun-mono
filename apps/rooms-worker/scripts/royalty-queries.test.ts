import { describe, expect, it } from "vitest";

import { ROYALTY_QUERIES } from "./royalty-queries";

describe("ROYALTY_QUERIES", () => {
  const entries = Object.entries(ROYALTY_QUERIES);

  it("covers every KPI the dashboard shows", () => {
    expect(Object.keys(ROYALTY_QUERIES).toSorted()).toEqual(
      [
        "decision-time",
        "games-per-day",
        "hand-types",
        "human-titles",
        "leave-rate",
        "pass-rate",
        "people-vs-bots",
        "game-length",
      ].toSorted(),
    );
  });

  it.each(entries)("%s reads v1 rows of royalty_play over the asked window", (_name, query) => {
    const sql = query(14);

    expect(sql).toContain("FROM royalty_play");
    expect(sql).toContain("blob8 = 'v1'");
    expect(sql).toContain("INTERVAL '14' DAY");
  });

  it.each(entries)("%s weights rows by their sample interval", (_name, query) => {
    expect(query(7)).toContain("_sample_interval");
  });

  it.each(entries)("%s uses the documented Analytics Engine function forms", (_name, query) => {
    const sql = query(7);

    expect(sql).not.toContain("quantileWeighted(");
    expect(sql).not.toMatch(/\bIF\(/);
  });
});
