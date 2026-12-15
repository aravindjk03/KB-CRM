import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Integration tests share one database and server: run files one at a time
    fileParallelism: false,
    env: {
      ENCRYPTION_KEY: process.env.ENCRYPTION_KEY || "unit-test-encryption-key-unit-test-encryption-key",
      AUTH_SECRET: process.env.AUTH_SECRET || "unit-test-auth-secret-unit-test-auth-secret-xx",
    },
  },
});
