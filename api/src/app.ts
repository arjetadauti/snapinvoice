import express from "express";
import session from "express-session";
import { PrismaSessionStore } from "@quixo3/prisma-session-store";
import { prisma } from "./db.js";
import { env } from "./env.js";
import { errorHandler, HttpError } from "./errors.js";
import { passport } from "./auth/passport.js";
import { requireSignedIn } from "./auth/guards.js";
import { authRouter } from "./routes/auth.js";
import { clientsRouter } from "./routes/clients.js";
import { documentsRouter } from "./routes/documents.js";
import { uploadRouter } from "./routes/upload.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  if (env.isProduction) app.set("trust proxy", 1);
  app.use(express.json({ limit: "100kb" }));

  // Sessions are stored in SQLite; the browser only gets a random id in an httpOnly cookie.
  app.use(
    session({
      name: "snapinvoice.sid",
      secret: env.sessionSecret,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: { httpOnly: true, sameSite: "lax", secure: env.isProduction, maxAge: 7 * 24 * 60 * 60 * 1000 },
      store: new PrismaSessionStore(prisma, {
        checkPeriod: 10 * 60 * 1000, // remove expired sessions every 10 minutes
        dbRecordIdIsSessionId: true,
      }),
    }),
  );
  app.use(passport.initialize());
  app.use(passport.session());

  // Health check: the server is up and the SQLite database answers.
  app.get("/health", async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: "ok", database: "ok", time: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: "error", database: "unreachable" });
    }
  });

  // ---- Public routes (the only ones) ----
  app.use("/api/auth", authRouter); // sign up, sign in, sign out, me
  app.use("/api/upload", uploadRouter); // the secret upload link is the access check

  // ---- Everything else under /api is closed by default ----
  app.use("/api", requireSignedIn);
  app.use("/api/clients", clientsRouter);
  app.use("/api/documents", documentsRouter);

  app.use("/api", (_req, _res, next) => next(new HttpError(404, "NOT_FOUND", "This endpoint does not exist.")));
  app.use(errorHandler);
  return app;
}
