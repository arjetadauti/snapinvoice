import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Load secrets from api/.env (never committed; see api/.env.example).
// The path is relative to this file, so it works from src/ and dist/
// no matter which folder the server is started from.
const here = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.resolve(here, "../.env"), quiet: true });
