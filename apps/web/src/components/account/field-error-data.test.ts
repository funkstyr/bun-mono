import { describe, expect, it } from "vitest";

import { isFieldError } from "./field-error-data";

describe("isFieldError", () => {
  it("accepts data naming a field and reason", () => {
    expect(isFieldError({ field: "username", reason: "taken" })).toBe(true);
  });

  it("accepts data that names no field", () => {
    expect(isFieldError({ reason: "rate-limited" })).toBe(true);
  });

  it("rejects data of another shape", () => {
    expect(isFieldError({ field: 42 })).toBe(false);
    expect(isFieldError(undefined)).toBe(false);
  });
});
