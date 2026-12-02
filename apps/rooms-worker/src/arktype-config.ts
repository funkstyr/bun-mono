import { configure } from "arktype/config";

// Workers forbid code generation from strings (`new Function`) while handling
// a request; it's allowed only at startup. arktype compiles each schema with
// it, and `@projects/room-protocol` builds kind schemas on first decode, which
// is inside a request. Jitless arktype checks without generating code. Must be
// imported before anything that loads arktype (first import in worker.ts).
configure({ jitless: true });
