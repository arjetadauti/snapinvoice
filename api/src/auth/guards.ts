import type { RequestHandler } from "express";
import type { Role } from "@prisma/client";
import { forbidden, HttpError, unauthorized } from "../errors.js";

// Closed by default: mounted in front of every /api route except the few public ones.
export const requireSignedIn: RequestHandler = (req, _res, next) => {
  if (!req.isAuthenticated()) return next(unauthorized());
  next();
};

// Each endpoint names the roles that may use it.
export const allow =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };

// Cookie-based requests that change data must be JSON. Browsers can't send
// cross-site JSON without CORS permission, so this blocks CSRF attacks.
export const requireJsonForWrites: RequestHandler = (req, _res, next) => {
  const writes = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method);
  if (writes && !req.is("application/json")) {
    return next(new HttpError(415, "JSON_REQUIRED", "Send the request body as JSON."));
  }
  next();
};

export const currentUser = (req: Express.Request): Express.User => {
  if (!req.user) throw unauthorized();
  return req.user;
};
