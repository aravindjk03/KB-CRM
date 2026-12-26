// Checks the configuration before anything touches the database: `npx tsx scripts/check-env.ts`.
import { enforceEnv } from "../src/lib/env";

try {
  process.loadEnvFile(); // local runs; does not override variables that are already set
} catch {} // no .env file: containers pass real environment variables
enforceEnv("startup check");
console.log("[config] startup check finished");
