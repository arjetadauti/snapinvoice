<img src="docs/brand/logo-icon.svg" width="64" alt="SnapInvoice logo">

# SnapInvoice

**SnapInvoice lets small businesses photograph their invoices with a phone, and AI turns them into ready-to-import data for their accountant, so accountants stop typing invoices by hand.**

For accounting offices and their small-business clients in Kosovo and North Macedonia.

## Start the project (3 commands)

You need [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 20.19 or newer. The commands work in PowerShell, macOS Terminal and Linux.

```bash
git clone https://github.com/arjetadauti/snapinvoice.git; cd snapinvoice
npm install
npm run dev
```

**Windows:** if `npm` says "running scripts is disabled on this system", run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, then try again.

- Landing page: http://localhost:5173
- Back end health check: http://localhost:3000/health (answers `{"status":"ok","database":"ok"}`)
- Database tables: `npm install` creates `api/prisma/snapinvoice.db` with all tables and test data. To look at them, run `npm run db:studio`.

## Try Flow 1

**Flow 1:** a client business photographs an invoice through its personal link, SnapInvoice reads it, and the accountant checks the fields and approves it into the right month. Details: [docs/flow-1.md](docs/flow-1.md).

1. Open http://localhost:5173 and click **Create account** (you become the office owner), or sign in with a test login below.
2. **Add client business**, then **Open** its upload link. It's the page the business sees on the phone.
3. Upload an invoice photo. Samples are in `api/prisma/seed-files/`.
4. Back in the app, open the business, click **Check**, fill in or fix the fields, and **Approve**.

Test logins (local testing only), all with the password `SnapInvoice-test-2026`:

| Role | Email | Sees |
|---|---|---|
| Office owner | `owner@demo.snapinvoice.test` | All clients of Demo Accounting Office |
| Accountant | `arben@demo.snapinvoice.test` | Only Furra Dardania |
| Accountant | `blerta@demo.snapinvoice.test` | Only Кафе Ура |
| Owner of another office | `owner@other.snapinvoice.test` | Only Other Client |

Upload links from the seed: http://localhost:5173/u/demo-furra-dardania and http://localhost:5173/u/demo-kafe-ura

Things to try that must fail: approve when net + VAT ≠ total, approve the duplicate invoice F-2026/1150 as Arben, open one of Blerta's documents as Arben, or open http://localhost:3000/api/clients in a private window (signed out). Browsers share the sign-in cookie across localhost ports, so a normal tab is still signed in.

## Tests

```bash
npm test
```
Runs the back-end tests on a fresh temporary database. They check that signed-out requests are refused (401), that an invoice is approved only when net + VAT = total, and the role, access and duplicate rules.

Start again with clean test data: `npm run db:reset` (stop `npm run dev` first).

## Secrets (API keys)

Copy `api/.env.example` to `api/.env` and fill in your own values. `api/.env` is git-ignored and must never be committed. The project starts without it: on first start it creates `api/.env` with a random `SESSION_SECRET`. Add `ANTHROPIC_API_KEY` there to switch on automatic reading of invoices. Without it, the accountant types the fields.

## What's inside
- `web/`: front end (React + TypeScript + Vite): landing page, sign-up/sign-in, Flow 1 screens
- `api/`: back end (Express + TypeScript), Prisma data models and migrations, SQLite database
- `docs/`: the business behind the code (start here)

## Docs
- [Business: problem, big picture, market, model](docs/business.md)
- [Brand book](docs/brand-book.md)
- [Business rules and flows](docs/rules-and-flows.md)
- [Stack](docs/stack.md)
- [Data model](docs/data-model.md)
- [Flow 1](docs/flow-1.md)

_Weekend 1: the business. Weekend 2: the frame. Weekend 3: sign-up, sign-in, roles and Flow 1._
