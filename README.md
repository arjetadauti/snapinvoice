<img src="docs/brand/logo-icon.svg" width="64" alt="SnapInvoice logo">

# SnapInvoice

**Small businesses photograph their invoices with a phone, AI reads them, and their accountant checks and approves the data instead of typing it by hand.**

> 🚧 **Work in progress.** The core flow (upload → AI reading → human check → approval) works locally. Exporting to accounting programs is next. Not deployed yet.

## About the project

Accountants in Kosovo and North Macedonia who keep the books for small businesses spend **3–4 working days every month** typing paper invoices and receipts into their accounting program. Both accountants I interviewed described the same thing: piles of paper at deadline time, late nights, and taking the office computer home at weekends.

SnapInvoice moves that typing to AI and keeps the accountant in control:

- **Client businesses** open a personal upload link on their phone and photograph each invoice. No app, no account.
- **AI** reads the supplier, tax number, invoice number, date, amounts and VAT, and says how sure it is of each field.
- **Accountants** see the photo next to the fields, fix anything highlighted, and approve. Nothing is approved without a human check.

It is built for small accounting offices and their small-business clients. The business background, interviews, brand and rules are in [`docs/`](docs/).

## Current features

What works today when you run it locally:

- **Office accounts:** sign up as office owner, sign in and sign out, with server-side sessions in an httpOnly cookie.
- **Roles and access:** owners see every client business of their office; accountants see only the businesses assigned to them; no one sees another office's data. Checked in the back end on every request.
- **Client businesses:** the owner adds a business (name, NUI/EDB tax number, VAT status) and gets its personal upload link.
- **Phone upload page:** the business takes or chooses photos or PDFs, previews them and sends them. Files are checked by their real content (JPG, PNG, WEBP, PDF, max 10 MB).
- **AI reading:** with a Claude API key set, each upload is read in the background into structured fields with a confidence score per field. Without a key, the accountant types the fields.
- **Review screen:** photo on the left, fields on the right. Uncertain fields (confidence below 0.8) are orange and must be confirmed before approval.
- **Business rules on approval:** net + VAT must equal the total (within €0.02), duplicates are blocked, the document goes into the month of its invoice date, and the supplier is linked to a partner record ("New partner" if new).
- **Plan limits:** uploads are refused when the trial is over or the month's document limit is reached.
- **Automated tests** for sign-in, roles, access and the approval rules.

## In progress / Roadmap

- [x] Business research, accountant interviews, brand book, rules and flows
- [x] Data model and database migrations
- [x] Sign-up, sign-in and roles (owner, accountant)
- [x] Add client businesses with personal upload links
- [x] Phone upload page for client businesses
- [x] AI reading of invoice fields with per-field confidence
- [x] Review and approval screen with business rules enforced in the back end
- [ ] Export an approved month as Excel/CSV in the WinGK import format, then lock the month
- [ ] Unlock a locked month (owner only, logged)
- [ ] "Ask client" questions on a document
- [ ] Monthly reminder to businesses and trial-ending reminder to offices
- [ ] Match suppliers to WinGK partner codes and remember them
- [ ] Invite accountants and assign client businesses in the app
- [ ] Reset upload links, multi-page documents
- [ ] Subscription plans and payments
- [ ] Deploy a hosted demo

## Tech stack

| Part | Technology |
|---|---|
| Front end | React 19, TypeScript, Vite, React Router |
| Back end | Node.js, Express 5, TypeScript, Passport (sessions), Zod, Multer |
| Database | SQLite through Prisma 6 (migrations and seed data) |
| AI | Claude API (Anthropic SDK) with structured output |
| Tests | Vitest and Supertest |
| Repo | npm workspaces (`api/` and `web/`) |

Why each was chosen: [docs/stack.md](docs/stack.md).

## Getting started

You need [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 20.19 or newer. The commands work in PowerShell, macOS Terminal and Linux.

```bash
git clone https://github.com/arjetadauti/snapinvoice.git
cd snapinvoice
npm install
npm run dev
```

`npm install` also creates the local SQLite database (`api/prisma/snapinvoice.db`) and fills it with test data.

- App: http://localhost:5173
- API health check: http://localhost:3000/health

**Windows:** if `npm` says "running scripts is disabled on this system", run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, then try again.

### Environment variables

The app starts without any setup: on first start it creates `api/.env` with a random `SESSION_SECRET`. To switch on AI reading, add your own Claude API key there. All variables are listed in [`api/.env.example`](api/.env.example). `api/.env` is git-ignored.

### Try it

1. Open http://localhost:5173 and click **Create account**, or sign in with a test login below.
2. **Add client business**, then open its upload link. That is the page the business sees on the phone.
3. Upload an invoice photo. Sample invoices are in `api/prisma/seed-files/`.
4. Back in the app, open the business, click **Check**, fix the fields and **Approve**.

Test logins from the seed data (local only), all with the password `SnapInvoice-test-2026`:

| Role | Email | Sees |
|---|---|---|
| Office owner | `owner@demo.snapinvoice.test` | All clients of Demo Accounting Office |
| Accountant | `arben@demo.snapinvoice.test` | Only Furra Dardania |
| Accountant | `blerta@demo.snapinvoice.test` | Only Кафе Ура |
| Owner of another office | `owner@other.snapinvoice.test` | Only Other Client |

Things that should be refused: approving when net + VAT ≠ total, approving the duplicate invoice F-2026/1150, or opening another accountant's document.

### Other commands

```bash
npm test            # back-end tests on a fresh temporary database
npm run typecheck   # type-check api and web
npm run build       # production build of api and web
npm run db:studio   # browse the database tables
npm run db:reset    # start again with clean test data (stop npm run dev first)
```

## Project structure

```
snapinvoice/
├── api/                  back end (Express + TypeScript)
│   ├── src/
│   │   ├── routes/       auth, clients, documents, upload
│   │   ├── services/     AI extraction, business rules, access, file storage
│   │   └── auth/         Passport sign-in and route guards
│   ├── prisma/           schema, migrations, seed data and sample invoices
│   └── tests/            API tests (Vitest + Supertest)
├── web/                  front end (React + TypeScript + Vite)
│   └── src/
│       ├── pages/        sign-up, sign-in, clients, upload, review
│       └── components/
├── docs/                 business, brand, rules and flows, stack, data model
└── screenshots/          screenshots for this README
```

## Screenshots

**Landing page**

<img src="screenshots/landing-page.png" width="720" alt="SnapInvoice landing page">

**The business uploads an invoice from its phone** (personal link, no account)

<img src="screenshots/upload-on-phone.png" width="300" alt="Upload page on a phone with one invoice photo ready to send">

**The accountant checks the AI's reading:** photo on the left, fields on the right. The AI was not sure about the total, so it is orange and must be confirmed.

<img src="screenshots/review-uncertain-field.png" width="720" alt="Review screen with the total field highlighted in orange">

**Business rule enforced:** approval is refused when net + VAT does not equal the total.

<img src="screenshots/rule-totals-must-add-up.png" width="720" alt="Review screen refusing approval because net plus VAT is 48.00, not 58.00">

**Approved:** saved in the month of the invoice date, supplier marked as a new partner.

<img src="screenshots/approved.png" width="720" alt="Approved document with read-only fields">

## Documentation

- [Business: problem, customers, market, pricing](docs/business.md)
- [Brand book](docs/brand-book.md)
- [Business rules and flows](docs/rules-and-flows.md)
- [Flow 1: from invoice photo to approved data](docs/flow-1.md)
- [Stack](docs/stack.md)
- [Data model](docs/data-model.md)

---

© 2026 Arjeta Dauti. All rights reserved.
