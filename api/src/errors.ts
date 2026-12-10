import type { ErrorRequestHandler } from "express";
import multer from "multer";
import { ZodError } from "zod";

// Every error the API sends has the same shape:
// { "error": { "code": "TOTALS_DO_NOT_ADD_UP", "message": "...", "fields": { ... } } }
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const unauthorized = () =>
  new HttpError(401, "NOT_SIGNED_IN", "Please sign in to continue.");
export const forbidden = () =>
  new HttpError(403, "FORBIDDEN", "Your role is not allowed to do this.");
export const notFound = (what = "This item") =>
  new HttpError(404, "NOT_FOUND", `${what} was not found, or you don't have access to it.`);

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, fields: err.fields } });
    return;
  }
  if (err instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of err.issues) {
      const key = issue.path.join(".") || "body";
      fields[key] ??= issue.message;
    }
    res.status(400).json({ error: { code: "VALIDATION_FAILED", message: "Some fields are missing or not valid.", fields } });
    return;
  }
  if (err instanceof multer.MulterError) {
    const tooBig = err.code === "LIMIT_FILE_SIZE";
    res.status(tooBig ? 413 : 400).json({
      error: {
        code: tooBig ? "FILE_TOO_LARGE" : "UPLOAD_FAILED",
        message: tooBig ? "Each file can be at most 10 MB." : "The upload could not be read. Try again with fewer files.",
      },
    });
    return;
  }
  if (err?.type === "entity.parse.failed") {
    res.status(400).json({ error: { code: "INVALID_JSON", message: "The request body is not valid JSON." } });
    return;
  }
  console.error(err);
  res.status(500).json({ error: { code: "SERVER_ERROR", message: "Something went wrong on our side. Please try again." } });
};
