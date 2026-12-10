# Flow 1: from invoice photo to approved data

**In one sentence:** a client business photographs an invoice through its personal link, SnapInvoice reads it, and the accountant checks the fields and approves it into the right month.

Without this flow SnapInvoice is useless: it's the part that replaces typing invoices by hand. It combines Flow 2 and Flow 3 (up to approval) from [rules-and-flows.md](rules-and-flows.md). Exporting the month comes next weekend.

## Roles

| Role | Signs in? | In this flow |
|---|---|---|
| **Office owner** (`OWNER`) | Yes, with email and password | Creates the office account, adds client businesses, shares upload links, checks and approves documents of **every** client of the office |
| **Accountant** (`ACCOUNTANT`) | Yes, with email and password | Checks and approves documents of the client businesses **assigned to them** only. Can't add client businesses |
| **Business client** | No account | Opens its personal upload link and sends photos. Sees only its own uploads and their status, never the numbers |
| **System** | n/a | Reads the document with AI (only when an API key is set) |

Accountant accounts and assignments come from the seed data this weekend. Inviting accountants from the app is a later flow.

## Steps

| # | Who | What happens | Screen | Endpoint(s) |
|---|---|---|---|---|
| 0 | Visitor | Creates an office account: name, email, password, office name, country, accounting program. Becomes the **owner** and is signed in. Free trial: 30 days, 200 documents | `/signup` (or `/signin`) | `POST /api/auth/signup`, `POST /api/auth/signin`, `GET /api/auth/me`, `POST /api/auth/signout` |
| 1 | Owner | Adds a client business (name, tax number NUI/EDB, VAT yes/no). SnapInvoice creates the business's **personal upload link** | `/app` → `/app/clients/new` | `GET /api/clients`, `POST /api/clients` |
| 2 | Business client | Opens the link on the phone, taps **Take photo** or **Choose files**, sees a preview, taps **Send**. Gets "Received: 1 document for December" | `/u/:token` | `GET /api/upload/:token`, `POST /api/upload/:token` |
| 3 | System | AI reads supplier, tax number, invoice number, date, currency, net, VAT, total, document type, and how sure it is of each field. Without an API key this step is skipped and the fields stay empty for the accountant to type | none (background) | none |
| 4 | Owner / Accountant | Opens the client business and sees the new document as **To check** | `/app/clients/:id` | `GET /api/clients/:id` |
| 5 | Owner / Accountant | Sees the photo next to the fields. Fields the AI wasn't sure about are **orange** and need a "Confirmed" tick. Corrects anything wrong and taps **Approve** | `/app/documents/:id` | `GET /api/documents/:id`, `GET /api/documents/:id/pages/1`, `POST /api/documents/:id/approve` |
| 6 | System | Saves the document as **Approved**, with who approved it and when, in the **month of the invoice date**, linked to the supplier's partner (new partner when the supplier is new) | `/app/documents/:id` (approved view) | (response of step 5) |

Every screen shows a loading state, an empty state ("No client businesses yet", "No documents yet", "Nothing sent yet") and a clear error message.

## Business rules in this flow

All of these are checked in the **back end**. The browser checks the same fields only to give faster feedback.

| Rule (from rules-and-flows.md) | How the back end enforces it | Refused with |
|---|---|---|
| **Access:** an accountant sees only assigned clients; nobody sees another office | Built into every database query (`api/src/services/access.ts`) | `404` "not found, or you don't have access to it" |
| **Roles:** only the owner adds client businesses | `allow("OWNER")` on the endpoint | `403` "Your role is not allowed to do this." |
| **Signed in:** everything except sign-up, sign-in and the upload link is closed | `requireSignedIn` in front of all other `/api` routes | `401` "Please sign in to continue." |
| **1.** Every document belongs to one business and one month, taken from the invoice date | The month is set from the invoice date on approval | – |
| **2.** Nothing is approved without a human check | Only `POST /approve` by a signed-in owner or accountant sets `APPROVED`; the AI never does | – |
| **3.** Uncertain fields must be looked at | Fields with confidence below 0.8 must be listed in `confirmedFields` | `422 LOW_CONFIDENCE_NOT_CONFIRMED` |
| **4.** The maths must add up (most important rule) | net + VAT must equal the total within €0.02 | `422 TOTALS_DO_NOT_ADD_UP` |
| **5.** Duplicates are blocked | Same supplier tax number + invoice number + total already approved for this business | `409 DUPLICATE` (document marked "Possible duplicate") |
| **6.** A locked month can't change | Approving into a locked month is refused | `409 MONTH_LOCKED` |
| **7.** Businesses see only their own uploads, never the numbers | The upload page returns only dates and a simple status | – |
| **8.** Every supplier is matched to a partner | Approval links the document to the supplier's partner, creating a "New partner" when needed | – |
| **9.** Original photos are never edited | Files are saved once (`wx`), with no endpoint to change them | – |
| **10.** The plan counts documents per month | Upload refused when the plan is inactive or the month's documents are used up | `403 PLAN_INACTIVE` / `DOCUMENT_LIMIT_REACHED` |
| **13.** A reset upload link stops working | Revoked or unknown tokens are refused | `404 LINK_NOT_VALID` |
| Also checked | Required fields, money format, date not in the future, a document can't be approved twice, file type by its real content (JPG, PNG, WEBP, PDF), max 10 MB and 10 files | `400` / `409` / `413` / `415` |

## Data model changes

One new migration, `auth_sessions_and_extraction_note`:
- **Session**: server-side sign-in sessions (the browser only holds a random id in an httpOnly cookie).
- **Document.extractionNote**: why the AI couldn't read a document, shown to the accountant.

## Not in this flow (next weekends)

Exporting the month and locking it, the "Ask client" question, inviting accountants and assigning clients in the app, resetting upload links, multi-page documents, payments.

## How to try it

After `npm install` and `npm run dev` (see the README):

1. Open http://localhost:5173 and click **Create account**, or sign in as a seed user (password `SnapInvoice-test-2026`):
   - owner: `owner@demo.snapinvoice.test`
   - accountant: `arben@demo.snapinvoice.test` (client **Furra Dardania**)
   - accountant: `blerta@demo.snapinvoice.test` (client **Кафе Ура**)
   - owner of another office: `owner@other.snapinvoice.test`
2. As owner, **Add client business**, then open its upload link.
3. Upload a photo. Sample invoices are in `api/prisma/seed-files/`.
4. Back in the app, open the business, click **Check**, fill in or fix the fields, and **Approve**.
