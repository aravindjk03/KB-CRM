// Exits with 0 only if every migration in prisma/migrations has finished on this database and none has failed.
import { readdirSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient({ log: [] });
let current = false;
try {
  const rows = await db.$queryRaw`SELECT migration_name AS name, finished_at IS NOT NULL AS done FROM _prisma_migrations WHERE rolled_back_at IS NULL`;
  const done = new Set(rows.filter((r) => r.done).map((r) => r.name));
  const wanted = readdirSync(new URL("../prisma/migrations", import.meta.url), { withFileTypes: true }).filter((e) => e.isDirectory());
  current = wanted.length > 0 && rows.every((r) => r.done) && wanted.every((e) => done.has(e.name));
} catch {} // new or unreachable database: let Prisma handle it
await db.$disconnect();
process.exit(current ? 0 : 1);
