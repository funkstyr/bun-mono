import { type } from "arktype";

// Shape of `ORPCError.data` the account router attaches to field-level
// failures (e.g. `{ field: "username", reason: "taken" }`).
export const fieldErrorData = type({ "field?": "string", "reason?": "string" });
