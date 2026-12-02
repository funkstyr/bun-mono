import { nodePreset } from "@projects/config/tsdown";

export default nodePreset({
  entry: ["src/**/*.ts", "!src/**/*.test.ts", "!src/**/_test-utils.ts"],
});
