import fs from "node:fs/promises";
import path from "node:path";
import { env } from "../env.js";

// Original invoice files are stored on disk under api/uploads/ (git-ignored)
// and are never changed after upload (rule 9). File names are generated,
// never taken from the user.

export type AllowedType = { mime: string; ext: string };

/** Detects the real file type from its first bytes, not from what the browser claims. */
export function detectType(buf: Buffer): AllowedType | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return { mime: "image/png", ext: "png" };
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP")
    return { mime: "image/webp", ext: "webp" };
  if (buf.length >= 5 && buf.toString("ascii", 0, 5) === "%PDF-") return { mime: "application/pdf", ext: "pdf" };
  return null;
}

export async function saveOriginal(documentId: string, pageNumber: number, data: Buffer, type: AllowedType) {
  const relative = path.join(documentId, `page-${pageNumber}.${type.ext}`);
  const full = path.join(env.uploadDir, relative);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, data, { flag: "wx" }); // wx: never overwrite an original
  return relative.split(path.sep).join("/");
}

export function originalPath(relative: string) {
  const full = path.resolve(env.uploadDir, relative);
  if (!full.startsWith(env.uploadDir + path.sep)) throw new Error("Invalid file path");
  return full;
}
