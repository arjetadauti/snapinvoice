// Used by `npm run db:reset`: deletes the LOCAL development database file and
// the uploaded files, so migrations and the seed can rebuild them from scratch.
// It only ever touches api/prisma/snapinvoice.db and api/uploads/.
import fs from "node:fs/promises";
import path from "node:path";
import { API_ROOT, env } from "../src/env.js";

if (env.isProduction || process.env.SNAPINVOICE_DATABASE_URL) {
  console.error("db:reset only resets the local development database.");
  process.exit(1);
}
const db = path.join(API_ROOT, "prisma", "snapinvoice.db");
for (const file of [db, `${db}-journal`]) await fs.rm(file, { force: true });
await fs.rm(env.uploadDir, { recursive: true, force: true });
console.log("Local database and uploads removed.");
