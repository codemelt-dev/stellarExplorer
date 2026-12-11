import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["lib/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["lib/stellar/humanize.ts", "lib/stellar/xdrDecode.ts"],
      reporter: ["text", "html", "json-summary"],
      thresholds: {
        perFile: true,
        statements: 95,
        branches: 90,
        functions: 100,
        lines: 95,
        "lib/stellar/xdrDecode.ts": {
          statements: 100,
          branches: 100,
          functions: 100,
          lines: 100,
        },
      },
    },
  },
});
