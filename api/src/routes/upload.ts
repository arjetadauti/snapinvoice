import { Router } from "express";
import multer from "multer";
import { prisma } from "../db.js";
import { env } from "../env.js";
import { HttpError } from "../errors.js";
import { extractDocument } from "../services/extract.js";
import { periodOf } from "../services/rules.js";
import { detectType, saveOriginal } from "../services/storage.js";

// Flow 1, step 2: the client business uploads invoices through its personal link.
// Public on purpose: the secret token in the link is the access check (no account).
// It never shows extracted numbers back to the business (rule 7).

export const uploadRouter = Router();

const MAX_FILES = 10;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: MAX_FILES },
});

const findLink = async (token: string) => {
  const link = await prisma.uploadLink.findFirst({
    where: { token, revokedAt: null }, // rule 13: a reset link stops working immediately
    include: { clientBusiness: { include: { office: { include: { subscription: true } } } } },
  });
  if (!link) {
    throw new HttpError(404, "LINK_NOT_VALID", "This upload link doesn't work. Ask your accountant for a new one.");
  }
  return link;
};

const STATUS_FOR_CLIENT: Record<string, string> = {
  PROCESSING: "Received",
  NEEDS_REVIEW: "Received",
  FAILED: "Received",
  DUPLICATE: "Received",
  WAITING_FOR_CLIENT: "Your accountant has a question",
  APPROVED: "Checked by your accountant",
};

// GET /api/upload/:token: the business name and what it has uploaded (no numbers).
uploadRouter.get("/:token", async (req, res) => {
  const link = await findLink(String(req.params.token));
  const documents = await prisma.document.findMany({
    where: { clientBusinessId: link.clientBusinessId },
    orderBy: { uploadedAt: "desc" },
    take: 50,
    select: { id: true, uploadedAt: true, status: true },
  });
  res.json({
    business: { name: link.clientBusiness.name },
    office: { name: link.clientBusiness.office.name },
    uploads: documents.map((d) => ({ id: d.id, uploadedAt: d.uploadedAt, status: STATUS_FOR_CLIENT[d.status] })),
  });
});

// POST /api/upload/:token (multipart, field "files"): one document per file.
uploadRouter.post("/:token", upload.array("files", MAX_FILES), async (req, res) => {
  const link = await findLink(String(req.params.token));
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (files.length === 0) {
    throw new HttpError(400, "NO_FILES", "Choose at least one photo or PDF to send.");
  }

  const types = files.map((f) => detectType(f.buffer));
  const badIndex = types.findIndex((t) => t === null);
  if (badIndex >= 0) {
    throw new HttpError(
      415,
      "UNSUPPORTED_FILE",
      `"${files[badIndex]!.originalname}" is not a photo (JPG, PNG, WEBP) or a PDF.`,
    );
  }

  // Rule 10: the plan counts documents per calendar month; unused ones don't roll over.
  const subscription = link.clientBusiness.office.subscription;
  const now = new Date();
  const trialOver = subscription?.plan === "TRIAL" && subscription.trialEndsAt && subscription.trialEndsAt < now;
  if (!subscription || subscription.status === "EXPIRED" || trialOver) {
    throw new HttpError(403, "PLAN_INACTIVE", "Your accountant's SnapInvoice plan is not active. Please tell them.");
  }
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const usedThisMonth = await prisma.document.count({
    where: { clientBusiness: { officeId: link.clientBusiness.officeId }, uploadedAt: { gte: monthStart } },
  });
  if (usedThisMonth + files.length > subscription.documentLimit) {
    throw new HttpError(
      403,
      "DOCUMENT_LIMIT_REACHED",
      "Your accountant's plan has no documents left this month. Please tell them.",
    );
  }

  // Until it is read, a document belongs to the month it was uploaded in (rule 1).
  const { year, month } = periodOf(now);
  const period = await prisma.period.upsert({
    where: { clientBusinessId_year_month: { clientBusinessId: link.clientBusinessId, year, month } },
    create: { clientBusinessId: link.clientBusinessId, year, month },
    update: {},
  });

  const created: string[] = [];
  for (const [i, file] of files.entries()) {
    const type = types[i]!;
    const doc = await prisma.document.create({
      data: {
        clientBusinessId: link.clientBusinessId,
        periodId: period.id,
        uploadLinkId: link.id,
        status: env.aiEnabled ? "PROCESSING" : "NEEDS_REVIEW",
        extractionNote: env.aiEnabled ? null : "Automatic reading is off on this server. Please type the fields.",
      },
    });
    const filePath = await saveOriginal(doc.id, 1, file.buffer, type);
    await prisma.documentPage.create({ data: { documentId: doc.id, pageNumber: 1, filePath, mimeType: type.mime } });
    created.push(doc.id);
  }

  // Read the documents in the background; the business doesn't wait for the AI.
  if (env.aiEnabled) {
    for (const id of created) void extractDocument(id);
  }

  const monthName = now.toLocaleString("en", { month: "long", timeZone: "UTC" });
  res.status(201).json({
    received: created.length,
    message: `Received: ${created.length} document${created.length === 1 ? "" : "s"} for ${monthName}.`,
  });
});
