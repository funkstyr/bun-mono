import { fileURLToPath } from "node:url";

import { browserPreset } from "@projects/config/vitest";

const browserSetup = fileURLToPath(import.meta.resolve("@projects/config/vitest-setup-browser"));
const uiSdkSetup = fileURLToPath(import.meta.resolve("@projects/config/vitest-setup-ui-sdk"));

export default browserPreset({ setupFiles: [browserSetup, uiSdkSetup] });
