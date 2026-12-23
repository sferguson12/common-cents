import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: [
      "src/apps-script/client/**/*.spec.ts",
      "src/apps-script/server/**/*.spec.ts",
      "src/cloud-run/**/*.spec.ts",
      "scripts/**/*.spec.mjs",
    ],
  },
});
