import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests-ui/setup.ts"],
    include: ["tests-ui/**/*.test.{ts,tsx}"],
    coverage: { reporter: ["text", "html"] },
  },
});
