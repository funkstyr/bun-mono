import { nodePreset } from "@projects/config/tsdown";

export default nodePreset({
  entry: ["src/server.ts", "src/web.ts", "src/native.ts"],
});
