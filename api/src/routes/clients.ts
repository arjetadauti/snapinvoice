import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { HttpError, notFound } from "../errors.js";
import { allow, currentUser, requireJsonForWrites } from "../auth/guards.js";
import { clientsVisibleTo } from "../services/access.js";

export const clientsRouter = Router();
clientsRouter.use(requireJsonForWrites);

const ClientBody = z.object({
  name: z.string().trim().min(2, "Enter the business name.").max(150),
  taxNumber: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z-]{6,20}$/, "Enter the tax number (NUI or EDB): 6 to 20 digits or letters."),
  vatRegistered: z.boolean().default(false),
  contactEmail: z.email("Enter a valid email address.").trim().optional().or(z.literal("").transform(() => undefined)),
  contactPhone: z.string().trim().max(40).optional(),
});

const newUploadToken = () => crypto.randomBytes(24).toString("base64url");

const documentCounts = async (clientIds: string[]) => {
  const rows = await prisma.document.groupBy({
    by: ["clientBusinessId", "status"],
    where: { clientBusinessId: { in: clientIds } },
    _count: true,
  });
  const counts: Record<string, Record<string, number>> = {};
  for (const r of rows) (counts[r.clientBusinessId] ??= {})[r.status] = r._count;
  return counts;
};

// GET /api/clients (OWNER, ACCOUNTANT): the client businesses this user may see.
clientsRouter.get("/", allow("OWNER", "ACCOUNTANT"), async (req, res) => {
  const user = currentUser(req);
  const clients = await prisma.clientBusiness.findMany({
    where: clientsVisibleTo(user),
    orderBy: { name: "asc" },
    select: { id: true, name: true, taxNumber: true, vatRegistered: true },
  });
  const counts = await documentCounts(clients.map((c) => c.id));
  res.json({
    clients: clients.map((c) => ({
      ...c,
      toReview: (counts[c.id]?.NEEDS_REVIEW ?? 0) + (counts[c.id]?.DUPLICATE ?? 0) + (counts[c.id]?.FAILED ?? 0),
      processing: counts[c.id]?.PROCESSING ?? 0,
      approved: counts[c.id]?.APPROVED ?? 0,
    })),
  });
});

// POST /api/clients (OWNER only): add a client business and create its personal upload link.
clientsRouter.post("/", allow("OWNER"), async (req, res) => {
  const user = currentUser(req);
  const body = ClientBody.parse(req.body);
  const existing = await prisma.clientBusiness.findUnique({
    where: { officeId_taxNumber: { officeId: user.officeId, taxNumber: body.taxNumber } },
  });
  if (existing) {
    throw new HttpError(409, "CLIENT_EXISTS", "A client business with this tax number already exists.", {
      taxNumber: "Already used by another client business.",
    });
  }
  const client = await prisma.clientBusiness.create({
    data: {
      officeId: user.officeId,
      name: body.name,
      taxNumber: body.taxNumber,
      vatRegistered: body.vatRegistered,
      contactEmail: body.contactEmail,
      contactPhone: body.contactPhone,
      uploadLinks: { create: { token: newUploadToken(), createdById: user.id } },
    },
    include: { uploadLinks: true },
  });
  res.status(201).json({
    client: { id: client.id, name: client.name, taxNumber: client.taxNumber, vatRegistered: client.vatRegistered },
    uploadToken: client.uploadLinks[0]!.token,
  });
});

// GET /api/clients/:id (OWNER, ACCOUNTANT): one client business and its documents.
// The access rule is part of the query: someone else's client gives 404.
clientsRouter.get("/:id", allow("OWNER", "ACCOUNTANT"), async (req, res) => {
  const user = currentUser(req);
  const client = await prisma.clientBusiness.findFirst({
    where: { id: String(req.params.id), ...clientsVisibleTo(user) },
    include: {
      uploadLinks: { where: { revokedAt: null }, orderBy: { createdAt: "desc" }, take: 1 },
      documents: {
        orderBy: { uploadedAt: "desc" },
        select: {
          id: true,
          status: true,
          type: true,
          supplierName: true,
          invoiceNumber: true,
          invoiceDate: true,
          totalAmount: true,
          currency: true,
          uploadedAt: true,
        },
      },
    },
  });
  if (!client) throw notFound("This client business");
  res.json({
    client: { id: client.id, name: client.name, taxNumber: client.taxNumber, vatRegistered: client.vatRegistered },
    // Only the owner shares upload links with clients.
    uploadToken: user.role === "OWNER" ? (client.uploadLinks[0]?.token ?? null) : null,
    documents: client.documents,
  });
});
