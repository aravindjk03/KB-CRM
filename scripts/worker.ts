// Long-running background worker: `npm run worker`. Processes the job queue every few seconds.
import { processDueJobs, scheduleDailyJobs } from "../src/lib/jobs";
import { enforceEnv } from "../src/lib/env";

let lastDaily = "";
let stopping = false;
process.on("unhandledRejection", (e) => console.error("[worker] unhandled rejection", e));
process.on("SIGTERM", () => (stopping = true));
process.on("SIGINT", () => (stopping = true));

async function loop() {
  enforceEnv("worker");
  console.log("[worker] started");
  while (!stopping) {
    try {
      const hour = new Date().toISOString().slice(0, 13);
      if (hour !== lastDaily) {
        await scheduleDailyJobs();
        lastDaily = hour;
      }
      const n = await processDueJobs(25);
      if (n) console.log(`[worker] processed ${n} job(s)`);
      if (n === 0) await new Promise((r) => setTimeout(r, 3000));
    } catch (e) {
      console.error("[worker] error", e);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  console.log("[worker] stopped");
  process.exit(0);
}
loop();
