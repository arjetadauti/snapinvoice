import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { HttpError, unauthorized } from "../errors.js";
import { hashPassword, passport, toSessionUser } from "../auth/passport.js";
import { requireJsonForWrites } from "../auth/guards.js";

export const authRouter = Router();
authRouter.use(requireJsonForWrites);

const TRIAL_DAYS = 30;
const TRIAL_DOCUMENTS = 200;

const SignUpBody = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(100),
  email: z.email("Enter a valid email address.").trim().toLowerCase().max(200),
  password: z
    .string()
    .min(10, "Use at least 10 characters.")
    .refine((p) => Buffer.byteLength(p) <= 72, "Use at most 72 characters."),
  officeName: z.string().trim().min(2, "Enter the name of your accounting office.").max(120),
  country: z.enum(["XK", "MK"], { error: "Choose Kosovo or North Macedonia." }),
  accountingProgram: z.enum(["WINGK", "FINANCA5", "ALPHA", "BILANC", "OTHER_EXCEL"], {
    error: "Choose your accounting program.",
  }),
});

const SignInBody = z.object({
  email: z.string().trim().min(1, "Enter your email."),
  password: z.string().min(1, "Enter your password."),
});

function signIn(req: Express.Request, user: Express.User) {
  return new Promise<void>((resolve, reject) => req.login(user, (err) => (err ? reject(err) : resolve())));
}

// POST /api/auth/signup (public): creates the office, its free trial and the owner account.
authRouter.post("/signup", async (req, res) => {
  const body = SignUpBody.parse(req.body);
  const exists = await prisma.user.findUnique({ where: { email: body.email } });
  if (exists) {
    throw new HttpError(409, "EMAIL_TAKEN", "An account with this email already exists. Sign in instead.", {
      email: "This email is already registered.",
    });
  }

  const passwordHash = await hashPassword(body.password);
  const user = await prisma.$transaction(async (tx) => {
    const office = await tx.office.create({
      data: {
        name: body.officeName,
        email: body.email,
        country: body.country,
        accountingProgram: body.accountingProgram,
        subscription: {
          create: {
            plan: "TRIAL",
            status: "TRIALING",
            documentLimit: TRIAL_DOCUMENTS,
            trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000),
          },
        },
      },
    });
    return tx.user.create({
      data: { officeId: office.id, name: body.name, email: body.email, passwordHash, role: "OWNER" },
    });
  });

  const sessionUser = toSessionUser(user);
  await signIn(req, sessionUser);
  res.status(201).json({ user: sessionUser });
});

// POST /api/auth/signin (public)
authRouter.post("/signin", (req, res, next) => {
  SignInBody.parse(req.body);
  passport.authenticate("local", (err: unknown, user: Express.User | false) => {
    if (err) return next(err);
    if (!user) return next(new HttpError(401, "WRONG_CREDENTIALS", "The email or password is not correct."));
    req.login(user, (loginErr) => {
      if (loginErr) return next(loginErr);
      res.json({ user });
    });
  })(req, res, next);
});

// POST /api/auth/signout
authRouter.post("/signout", (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);
    req.session.destroy(() => {
      res.clearCookie("snapinvoice.sid");
      res.status(204).end();
    });
  });
});

// GET /api/auth/me: who is signed in (401 when nobody is).
authRouter.get("/me", async (req, res) => {
  if (!req.user) throw unauthorized();
  const office = await prisma.office.findUnique({
    where: { id: req.user.officeId },
    select: { name: true, country: true, accountingProgram: true },
  });
  res.json({ user: req.user, office });
});
