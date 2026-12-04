import { type } from "arktype";

// Shape of `ORPCError.data` the account router attaches to field-level
// failures (e.g. `{ field: "username", reason: "taken" }`).
const fieldErrorData = type({ "field?": "string", "reason?": "string" });

type FieldError = typeof fieldErrorData.infer;

// True when an account error's data is field-level. A guard rather than the
// Type, so the components don't import arktype: Vite plugins that rewrite
// `.tsx` after arktype's precompile would fail the build (ADR 0013).
export function isFieldError(data: unknown): data is FieldError {
  return !(fieldErrorData(data) instanceof type.errors);
}
