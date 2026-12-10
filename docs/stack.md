# SnapInvoice: Stack

| Part | Technology | Why (one sentence) |
|---|---|---|
| **Front end** | **React + TypeScript, built with Vite** | React is the most widely used way to build the accountant's review screen (photo on the left, fields on the right), and Vite starts in under a second with a ready-made starter template. |
| **Back end** | **Node.js + Express + TypeScript** | One language (TypeScript) for the front and back end means Claude and I only work in one language, and Express is the simplest, best-known way to answer HTTP requests like `/health`. |
| **Database** | **SQLite through Prisma** | SQLite is one file with nothing to install, and Prisma turns the data models into tables with real migrations, so the schema is readable for me and for Claude. |

## Versions
- Node.js 20.19 or newer (tested on Node 22)
- React 19, Vite 8, TypeScript
- Express 5
- Prisma 6 (pinned to 6.19.x on purpose: the npm "latest" tag points to a Prisma 8 release candidate)

## How the parts fit
- One repository with **npm workspaces**: `web/` (front end) and `api/` (back end).
- `npm install` at the root installs both and runs the database migrations.
- `npm run dev` at the root starts both:
  - front end: http://localhost:5173
  - back end: http://localhost:3000, health check at http://localhost:3000/health
- The database is the file `api/prisma/snapinvoice.db`. It's created by the migrations and is **never committed** (see `.gitignore`).

## Sign-in and security (Weekend 3)
| Part | Library | Why |
|---|---|---|
| Sign-in | **Passport.js** (`passport-local`) | The standard sign-in library for Express, so no hand-written login logic. |
| Sessions | **express-session** + **@quixo3/prisma-session-store** | Sessions live in SQLite; the browser only holds a random id in an httpOnly, SameSite=Lax cookie. |
| Passwords | **bcryptjs** (cost 12) | Passwords are only ever stored as bcrypt hashes. Pure JavaScript, so it installs on Windows without build tools. |
| Validation | **zod** | Every request body is checked with a schema before it reaches the database. |
| Uploads | **multer** | Reads the photos; the real file type is checked from the file's first bytes. |
| Tests | **Vitest** + **Supertest** | Call the real API against a fresh temporary SQLite database. |
| Front-end routing | **React Router** | Pages, and guards that send signed-out visitors to sign-in. |

The front end calls the API through the Vite dev server (`/api` is proxied to port 3000), so browser and API share one address and the cookie needs no CORS.

## Secrets
- Stored in `api/.env`, loaded by `api/src/env.ts` with **dotenv**. The file is git-ignored; `api/.env.example` lists the variable names without values.
- `SESSION_SECRET`: signs the sign-in cookie. Created automatically in `api/.env` on first start in development; must be set in production.
- `ANTHROPIC_API_KEY`: the Claude API key for reading invoices. Without it, uploads go straight to the accountant with empty fields.
- `ANTHROPIC_MODEL` (optional): defaults to `claude-opus-5-5`. Set `claude-haiku-5-5` to test the cheaper model.

## Later
- AI reading of invoices: a vision model called from the back end.
- File storage for invoice photos: local folder in development, cloud storage in production.
- SQLite is fine for the first customers. Moving to Postgres later is a one-line change in `schema.prisma` plus a new migration.
