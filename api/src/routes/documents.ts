import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db.js";
import { HttpError, notFound } from "../errors.js";
import { allow, currentUser, requireJsonForWrites } from "../auth/guards.js";
import { documentsVisibleTo } from "../services/access.js";
import { lowConfidenceFields, parseConfidence, periodOf, REVIEW_FIELDS, totalsAddUp } from "../services/rules.js";
import { originalPath } from "../services/storage.js";

export const documentsRouter = Router();
documentsRouter.use(requireJsonForWrites);

const money = (label: string) =>
  z
    .string({ error: `Enter the ${label}.` })
    .trim()
    .regex(/^-?\d{1,12}(\.\d{1,2})?$/, `Enter the ${label} as a number, e.g. 1234.50.`);

const ApproveBody = z.object({
  type: z.enum(["INVOICE", "RECEIPT", "CREDIT_NOTE", "OTHER"], { error: "Choose the document type." }),
  supplierName: z.string({ error: "Enter the supplier name." }).trim().min(2, "Enter the supplier name.").max(200),
  supplierTaxNumber: z
    .string({ error: "Enter the supplier's tax number." })
    .trim()
    .regex(/^[0-9A-Za-z-]{6,20}$/, "Enter the supplier's tax number: 6 to 20 digits or letters."),
  invoiceNumber: z.string({ error: "Enter the invoice number." }).trim().min(1, "Enter the invoice number.").max(60),
  invoiceDate: z
    .string({ error: "Enter the invoice date." })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date as YYYY-MM-DD.")
    .transform((v) => new Date(`${v}T00:00:00Z`))
    .refine((d) => !Number.isNaN(d.getTime()), "This date does not exist.")
    .refine((d) => d.getTime() <= Date.now() + 24 * 60 * 60 * 1000, "The invoice date can't be in the future."),
  currency: z.string({ error: "Enter the currency." }).trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a 3-letter currency code, e.g. EUR or MKD."),
  netAmount: money("net amount"),
  vatAmount: money("VAT amount"),
  totalAmount: money("total"),
  // Rule 3: the orange (low-confidence) fields the accountant has looked at and confirmed.
  confirmedFields: z.array(z.enum(REVIEW_FIELDS)).default([]),
});

const findVisible = async (user: Express.User, id: string) => {
  const doc = await prisma.document.findFirst({
    where: { id, ...documentsVisibleTo(user) },
    include: {
      clientBusiness: { select: { id: true, name: true, taxNumber: true } },
      period: true,
      partner: true,
      pages: { orderBy: { pageNumber: "asc" }, select: { pageNumber: true, mimeType: true } },
      approvedBy: { select: { name: true } },
    },
  });
  if (!doc) throw notFound("This document");
  return doc;
};

const present = (doc: Awaited<ReturnType<typeof findVisible>>) => ({
  id: doc.id,
  status: doc.status,
  type: doc.type,
  client: doc.clientBusiness,
  period: { year: doc.period.year, month: doc.period.month, status: doc.period.status },
  fields: {
    type: doc.type,
    supplierName: doc.supplierName,
    supplierTaxNumber: doc.supplierTaxNumber,
    invoiceNumber: doc.invoiceNumber,
    invoiceDate: doc.invoiceDate?.toISOString().slice(0, 10) ?? null,
    currency: doc.currency,
    netAmount: doc.netAmount?.toFixed(2) ?? null,
    vatAmount: doc.vatAmount?.toFixed(2) ?? null,
    totalAmount: doc.totalAmount?.toFixed(2) ?? null,
  },
  confidence: parseConfidence(doc.fieldConfidence),
  lowConfidenceFields: lowConfidenceFields(doc.fieldConfidence),
  extractionNote: doc.extractionNote,
  partner: doc.partner ? { name: doc.partner.name, partnerCode: doc.partner.partnerCode } : null,
  pages: doc.pages,
  uploadedAt: doc.uploadedAt,
  approvedAt: doc.approvedAt,
  approvedBy: doc.approvedBy?.name ?? null,
  duplicateOfId: doc.duplicateOfId,
});

// GET /api/documents/:id (OWNER, ACCOUNTANT)
documentsRouter.get("/:id", allow("OWNER", "ACCOUNTANT"), async (req, res) => {
  const doc = await findVisible(currentUser(req), String(req.params.id));
  res.json({ document: present(doc) });
});

// GET /api/documents/:id/pages/:page (OWNER, ACCOUNTANT): the original photo or PDF.
documentsRouter.get("/:id/pages/:page", allow("OWNER", "ACCOUNTANT"), async (req, res) => {
  const user = currentUser(req);
  const page = await prisma.documentPage.findFirst({
    where: { documentId: String(req.params.id), pageNumber: Number(String(req.params.page)), document: documentsVisibleTo(user) },
  });
  if (!page) throw notFound("This page");
  res.setHeader("Content-Type", page.mimeType);
  res.setHeader("Cache-Control", "private, max-age=3600");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.sendFile(originalPath(page.filePath));
});

// POST /api/documents/:id/approve (OWNER, ACCOUNTANT): the accountant checked the fields.
documentsRouter.post("/:id/approve", allow("OWNER", "ACCOUNTANT"), async (req, res) => {
  const user = currentUser(req);
  const doc = await findVisible(user, String(req.params.id));
  const body = ApproveBody.parse(req.body);

  if (doc.status === "PROCESSING") {
    throw new HttpError(409, "STILL_READING", "SnapInvoice is still reading this document. Try again in a minute.");
  }
  if (doc.status === "APPROVED") {
    throw new HttpError(409, "ALREADY_APPROVED", "This document is already approved.");
  }

  // Rule 3: uncertain fields must be looked at.
  const unconfirmed = lowConfidenceFields(doc.fieldConfidence).filter((f) => !body.confirmedFields.includes(f));
  if (unconfirmed.length > 0) {
    throw new HttpError(
      422,
      "LOW_CONFIDENCE_NOT_CONFIRMED",
      "Check and confirm the highlighted fields before approving.",
      Object.fromEntries(unconfirmed.map((f) => [f, "Check this field and tick Confirmed."])),
    );
  }

  // Rule 4: the maths must add up.
  const net = new Prisma.Decimal(body.netAmount);
  const vat = new Prisma.Decimal(body.vatAmount);
  const total = new Prisma.Decimal(body.totalAmount);
  if (!totalsAddUp(net, vat, total)) {
    const expected = net.plus(vat).toFixed(2);
    throw new HttpError(
      422,
      "TOTALS_DO_NOT_ADD_UP",
      `Net + VAT is ${expected}, but the total is ${total.toFixed(2)}. Fix the amounts before approving.`,
      { totalAmount: `Net + VAT = ${expected}` },
    );
  }

  // Rule 1 + rule 6: the month comes from the invoice date, and a locked month can't change.
  const { year, month } = periodOf(body.invoiceDate);
  const targetPeriod = await prisma.period.findUnique({
    where: { clientBusinessId_year_month: { clientBusinessId: doc.clientBusinessId, year, month } },
  });
  if (targetPeriod?.status === "LOCKED") {
    throw new HttpError(
      409,
      "MONTH_LOCKED",
      `${String(month).padStart(2, "0")}/${year} is already exported and locked. Ask the office owner to unlock it first.`,
      { invoiceDate: "This month is locked." },
    );
  }

  // Rule 5: the same invoice can't be approved twice for one business.
  const duplicate = await prisma.document.findFirst({
    where: {
      id: { not: doc.id },
      clientBusinessId: doc.clientBusinessId,
      status: "APPROVED",
      supplierTaxNumber: body.supplierTaxNumber,
      invoiceNumber: body.invoiceNumber,
      totalAmount: total,
    },
    select: { id: true },
  });
  if (duplicate) {
    await prisma.document.update({ where: { id: doc.id }, data: { status: "DUPLICATE", duplicateOfId: duplicate.id } });
    throw new HttpError(
      409,
      "DUPLICATE",
      "This invoice (same supplier tax number, invoice number and total) is already approved for this business.",
      { invoiceNumber: "Already approved on another document." },
    );
  }

  await prisma.$transaction(async (tx) => {
    const period = await tx.period.upsert({
      where: { clientBusinessId_year_month: { clientBusinessId: doc.clientBusinessId, year, month } },
      create: { clientBusinessId: doc.clientBusinessId, year, month },
      update: {},
    });
    // Rule 8: every supplier is matched to a partner; a new one has no partner code yet.
    const partner = await tx.partner.upsert({
      where: {
        clientBusinessId_taxNumber: { clientBusinessId: doc.clientBusinessId, taxNumber: body.supplierTaxNumber },
      },
      create: { clientBusinessId: doc.clientBusinessId, taxNumber: body.supplierTaxNumber, name: body.supplierName },
      update: {},
    });
    // The status check in the WHERE stops two accountants approving at the same moment.
    const updated = await tx.document.updateMany({
      where: { id: doc.id, status: { notIn: ["APPROVED", "PROCESSING"] } },
      data: {
        type: body.type,
        supplierName: body.supplierName,
        supplierTaxNumber: body.supplierTaxNumber,
        invoiceNumber: body.invoiceNumber,
        invoiceDate: body.invoiceDate,
        currency: body.currency,
        netAmount: net,
        vatAmount: vat,
        totalAmount: total,
        status: "APPROVED",
        approvedById: user.id,
        approvedAt: new Date(),
        periodId: period.id,
        partnerId: partner.id,
        duplicateOfId: null,
      },
    });
    if (updated.count === 0) throw new HttpError(409, "ALREADY_APPROVED", "This document was just approved by someone else.");
  });

  res.json({ document: present(await findVisible(user, doc.id)) });
});
