import { config } from "dotenv";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Load secrets from api/.env (never committed; see api/.env.example).
// The path is relative to this file, so it works from src/ and dist/
// no matter which folder the server is started from.
const here = path.dirname(fileURLToPath(import.meta.url));
export const API_ROOT = path.resolve(here, "..");
const envFile = path.join(API_ROOT, ".env");
config({ path: envFile, quiet: true });

// SESSION_SECRET signs the sign-in cookie. In development it is created once
// and saved to api/.env (git-ignored), so nobody has to set it by hand and it
// never goes into git. In production it must be set explicitly.
if (!process.env.SESSION_SECRET) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set in production.");
  }
  const secret = crypto.randomBytes(32).toString("hex");
  process.env.SESSION_SECRET = secret;
  if (process.env.NODE_ENV !== "test") {
    fs.appendFileSync(envFile, `\n# Generated on first start. Keep it secret.\nSESSION_SECRET=${secret}\n`);
  }
}

export const env = {
  port: Number(process.env.PORT ?? 3000),
  isProduction: process.env.NODE_ENV === "production",
  sessionSecret: process.env.SESSION_SECRET!,
  // AI reading runs only when a Claude API key is configured.
  aiEnabled: Boolean(process.env.ANTHROPIC_API_KEY) && process.env.NODE_ENV !== "test",
  aiModel: process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5",
  uploadDir: path.resolve(API_ROOT, process.env.UPLOAD_DIR ?? "uploads"),
};
