import bcrypt from "bcryptjs";
import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import type { Role } from "@prisma/client";
import { prisma } from "../db.js";

// What the back end knows about the signed-in user on every request (req.user).
declare global {
  namespace Express {
    interface User {
      id: string;
      officeId: string;
      role: Role;
      name: string;
      email: string;
    }
  }
}

const toSessionUser = (u: { id: string; officeId: string; role: Role; name: string; email: string }): Express.User => ({
  id: u.id,
  officeId: u.officeId,
  role: u.role,
  name: u.name,
  email: u.email,
});

export const hashPassword = (password: string) => bcrypt.hash(password, 12);

// Used when the email is unknown, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);

passport.use(
  new LocalStrategy({ usernameField: "email", passwordField: "password" }, async (email, password, done) => {
    try {
      const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
      // Compare even when the user doesn't exist, so timing doesn't reveal which emails exist.
      const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
      if (!user || !ok) return done(null, false);
      return done(null, toSessionUser(user));
    } catch (err) {
      return done(err);
    }
  }),
);

// The session stores only the user id; the user is re-read on every request,
// so a changed role or a deleted user takes effect immediately.
passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser(async (id: string, done) => {
  try {
    const user = await prisma.user.findUnique({ where: { id } });
    done(null, user ? toSessionUser(user) : false);
  } catch (err) {
    done(err);
  }
});

export { passport, toSessionUser };
