// Every test run gets its own fresh SQLite database and upload folder in the
// system temp folder, with all migrations and the seed data applied.
// The development database (api/prisma/snapinvoice.db) is never touched.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "snapinvoice-test-"));
const dbFile = path.join(dir, "test.db").split(path.sep).join("/");

process.env.NODE_ENV = "test";
process.env.SNAPINVOICE_DATABASE_URL = `file:${dbFile}`;
process.env.UPLOAD_DIR = path.join(dir, "uploads");
process.env.SESSION_SECRET = "test-only-secret";
delete process.env.ANTHROPIC_API_KEY; // tests never call the AI

const run = (cmd: string, args: string[]) =>
  execFileSync(process.platform === "win32" ? `${cmd}.cmd` : cmd, args, {
    cwd: apiRoot,
    env: process.env,
    stdio: "pipe",
    shell: process.platform === "win32",
  });

const migrationsDir = path.join(apiRoot, "prisma", "migrations");
for (const name of fs.readdirSync(migrationsDir).filter((n) => /^\d+_/.test(n)).sort()) {
  run("npx", ["prisma", "db", "execute", "--url", `file:${dbFile}`, "--file", path.join(migrationsDir, name, "migration.sql")]);
}
run("npx", ["tsx", "prisma/seed.ts"]);
