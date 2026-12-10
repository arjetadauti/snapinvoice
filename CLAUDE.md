# CLAUDE.md

SnapInvoice: small businesses photograph invoices, AI reads them, and accountants in Kosovo and North Macedonia check and export them instead of typing.

## Rule number one
**Read `docs/` before you change anything.** The business, brand, rules and data model there are the source of truth. If code and docs disagree, ask. Don't guess.
- `docs/business.md`: problem, customers, market, price
- `docs/brand-book.md`: name, colours, fonts, tone of voice
- `docs/rules-and-flows.md`: roles, flows, business rules, what v1 will NOT do
- `docs/stack.md`: technologies and why
- `docs/data-model.md`: the models and the diagram
- `docs/flow-1.md`: Flow 1 (photo → AI → accountant approves): steps, screens, endpoints, rules

## Stack
- Front end: React 19 + TypeScript + Vite (`web/`)
- Back end: Node.js + Express 5 + TypeScript (`api/`)
- Database: SQLite through Prisma 6 (pinned to 6.x, don't upgrade to the Prisma 8 RC)
- Sign-in: Passport.js (local strategy) + express-session, sessions stored in SQLite (`Session` table), passwords hashed with bcryptjs
- Validation: zod. Uploads: multer. AI: Anthropic SDK (`@anthropic-ai/sdk`), only when `ANTHROPIC_API_KEY` is set
- Tests: Vitest + Supertest (`api/tests/`), each run on a fresh temporary SQLite database
- npm workspaces at the root

## Folder layout
```
snapinvoice/
├── CLAUDE.md
├── package.json            root: workspaces + dev/build/test scripts
├── docs/                   business docs, brand, rules, stack, data model, flow-1
├── api/                    back end
│   ├── .env.example        which secrets exist (copy to .env)
│   ├── src/env.ts          loads api/.env (must be imported first)
│   ├── src/index.ts        starts the server
│   ├── src/app.ts          Express app: public routes, then "closed by default" gate
│   ├── src/db.ts           shared Prisma client
│   ├── src/errors.ts       HttpError + one JSON error format
│   ├── src/auth/           passport.ts (sign-in), guards.ts (requireSignedIn, allow(roles))
│   ├── src/routes/         auth, clients, documents, upload (one file per resource)
│   ├── src/services/       access.ts (who sees what), rules.ts (business rules), storage.ts, extract.ts (AI)
│   ├── tests/              Vitest tests + setup (temporary database)
│   ├── uploads/            original invoice files (git-ignored)
│   └── prisma/
│       ├── schema.prisma   data models
│       ├── migrations/     committed migrations
│       ├── seed.ts         test users and documents
│       ├── seed-files/     sample invoice images
│       └── snapinvoice.db  SQLite file (git-ignored)
└── web/                    front end
    ├── vite.config.ts      proxies /api to the back end (same address, cookie works)
    └── src/
        ├── main.tsx        routes
        ├── auth.tsx        who is signed in + RequireAuth(roles)
        ├── api.ts          fetch wrapper (ApiError)
        ├── components/     ui.tsx (Loading, ErrorBox, Empty, fields), UploadLink
        ├── pages/          SignIn, SignUp, Clients, NewClient, Client, Review, Upload
        └── App.tsx         landing page
```

## Commands (run from the repo root)
```bash
npm install          # installs both projects and runs DB migrations
npm run dev          # api on :3000 and web on :5173
npm run build        # builds api and web
npm run typecheck    # type checks both
npm test             # back-end tests (fresh temporary database)
npm run db:seed      # add the test users (only if missing)
npm run db:reset     # delete the local database + uploads, migrate, seed again
npm run db:studio    # browse the SQLite tables
```
New migration after editing the schema: `npm run db:migrate:new -w @snapinvoice/api -- --name what_changed`

## Security rules (don't break these)
- Every `/api` route is closed by default: new routers go **after** `app.use("/api", requireSignedIn)` in `app.ts`. Only auth and the upload link are public.
- Every endpoint names its roles with `allow(...)`.
- Every query for office data uses `clientsVisibleTo(user)` / `documentsVisibleTo(user)` from `services/access.ts`. Another user's data gives **404**, not 403.
- Business rules are enforced in the back end (`services/rules.ts` and the routes); the browser only repeats them for faster feedback.
- Errors are thrown as `HttpError(status, CODE, message, fields)`. Use 400 validation, 401 signed out, 403 wrong role, 404 not yours, 409 conflict, 422 broken business rule.
- Never hand-write password handling: bcryptjs + Passport only.

## Conventions
- TypeScript everywhere, strict mode.
- Use the brand tokens in `web/src/index.css` (`--green`, `--navy`, `--paper`), never new colours. Fonts: Space Grotesk (headings), Inter (text and numbers).
- Money is `Decimal`, never float.
- Every schema change = a new Prisma migration and an update to `docs/data-model.md`.
- Never commit `*.db` files or `.env`. Secrets live in `api/.env` (git-ignored); list every new variable, without its value, in `api/.env.example`.
- Never put an API key in code, docs, commits or chat.
- Tone in any UI copy: clear, precise, calm. Never promise "100% automatic".
- Every new business rule gets a test in `api/tests/`.
- Keep to the current weekend's scope: don't add endpoints or screens that weren't asked for.
