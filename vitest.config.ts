import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    pool: "forks",
    fileParallelism: false,
    include: ["tests/server/**/*.test.ts"],
    globalSetup: ["tests/server/global-setup.ts"],
    setupFiles: ["tests/server/setup.ts"],
    env: loadEnv("test", process.cwd(), ""),
    testTimeout: 20_000,
  },
});
