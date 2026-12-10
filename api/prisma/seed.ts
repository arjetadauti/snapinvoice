// Test data so Flow 1 can be tried right after cloning.
// Runs automatically on `npm install` (only when the database is still empty).
// The passwords below are for local testing only. Never use them anywhere real.

import "../src/env.js";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Prisma, PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { env } from "../src/env.js";

if (env.isProduction) {
  console.error("Refusing to seed test users in production.");
  process.exit(1);
}

const url = process.env.SNAPINVOICE_DATABASE_URL;
const prisma = new PrismaClient(url ? { datasourceUrl: url } : undefined);
const here = path.dirname(fileURLToPath(import.meta.url));

export const TEST_PASSWORD = "SnapInvoice-test-2026";
export const TEST_USERS = {
  owner: "owner@demo.snapinvoice.test",
  accountant: "arben@demo.snapinvoice.test",
  accountant2: "blerta@demo.snapinvoice.test",
  otherOwner: "owner@other.snapinvoice.test",
};

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const dec = (v: string) => new Prisma.Decimal(v);

async function copySample(documentId: string, file: string) {
  const relative = `${documentId}/page-1.png`;
  const target = path.join(env.uploadDir, relative);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.copyFile(path.join(here, "seed-files", file), target);
  return relative;
}

async function main() {
  if (await prisma.user.findUnique({ where: { email: TEST_USERS.owner } })) {
    console.log("Seed: test data already there, nothing to do.");
    return;
  }

  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 12);
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;

  // ---- Office 1: the demo office ----
  const office = await prisma.office.create({
    data: {
      name: "Demo Accounting Office",
      email: TEST_USERS.owner,
      country: "XK",
      accountingProgram: "WINGK",
      subscription: { create: { plan: "OFFICE", status: "ACTIVE", documentLimit: 1500 } },
    },
  });
  const owner = await prisma.user.create({
    data: { officeId: office.id, name: "Drita Krasniqi", email: TEST_USERS.owner, passwordHash, role: "OWNER" },
  });
  const arben = await prisma.user.create({
    data: { officeId: office.id, name: "Arben Gashi", email: TEST_USERS.accountant, passwordHash, role: "ACCOUNTANT" },
  });
  const blerta = await prisma.user.create({
    data: { officeId: office.id, name: "Blerta Hoxha", email: TEST_USERS.accountant2, passwordHash, role: "ACCOUNTANT" },
  });

  // Client 1: assigned to Arben. Client 2: assigned to Blerta.
  const furra = await prisma.clientBusiness.create({
    data: {
      officeId: office.id,
      name: "Furra Dardania",
      taxNumber: "812345678",
      vatRegistered: true,
      contactEmail: "furra@example.com",
      assignments: { create: { userId: arben.id } },
      uploadLinks: { create: { token: "demo-furra-dardania", createdById: owner.id } },
    },
    include: { uploadLinks: true },
  });
  const kafe = await prisma.clientBusiness.create({
    data: {
      officeId: office.id,
      name: "Кафе Ура",
      taxNumber: "4057001234567",
      vatRegistered: true,
      assignments: { create: { userId: blerta.id } },
      uploadLinks: { create: { token: "demo-kafe-ura", createdById: owner.id } },
    },
    include: { uploadLinks: true },
  });

  const furraNow = await prisma.period.create({ data: { clientBusinessId: furra.id, year, month } });
  const furraPrev = await prisma.period.create({
    data: { clientBusinessId: furra.id, year: month === 1 ? year - 1 : year, month: month === 1 ? 12 : month - 1 },
  });
  const kafeNow = await prisma.period.create({ data: { clientBusinessId: kafe.id, year, month } });

  const agroLumi = await prisma.partner.create({
    data: { clientBusinessId: furra.id, name: "Agro Lumi Sh.p.k.", taxNumber: "811234567", partnerCode: "D-0142" },
  });

  // A: read by AI, waiting for review. The total is uncertain (orange) and must be confirmed.
  const a = await prisma.document.create({
    data: {
      clientBusinessId: furra.id,
      periodId: furraNow.id,
      uploadLinkId: furra.uploadLinks[0]!.id,
      status: "NEEDS_REVIEW",
      type: "INVOICE",
      supplierName: "Agro Lumi Sh.p.k.",
      supplierTaxNumber: "811234567",
      invoiceNumber: "F-2026/1184",
      invoiceDate: day("2026-12-03"),
      currency: "EUR",
      netAmount: dec("40.68"),
      vatAmount: dec("7.32"),
      totalAmount: dec("48.00"),
      fieldConfidence: JSON.stringify({
        type: 0.97, supplierName: 0.98, supplierTaxNumber: 0.95, invoiceNumber: 0.93, invoiceDate: 0.96,
        currency: 0.99, netAmount: 0.9, vatAmount: 0.88, totalAmount: 0.62,
      }),
    },
  });

  // B: approved last month.
  const b = await prisma.document.create({
    data: {
      clientBusinessId: furra.id,
      periodId: furraPrev.id,
      uploadLinkId: furra.uploadLinks[0]!.id,
      partnerId: agroLumi.id,
      status: "APPROVED",
      type: "INVOICE",
      supplierName: "Agro Lumi Sh.p.k.",
      supplierTaxNumber: "811234567",
      invoiceNumber: "F-2026/1150",
      invoiceDate: day("2026-11-21"),
      currency: "EUR",
      netAmount: dec("101.69"),
      vatAmount: dec("18.31"),
      totalAmount: dec("120.00"),
      approvedById: arben.id,
      approvedAt: day("2026-11-24"),
      uploadedAt: day("2026-11-22"),
    },
  });

  // C: the same invoice as B, uploaded again by mistake. Approving it must fail (rule 5).
  const c = await prisma.document.create({
    data: {
      clientBusinessId: furra.id,
      periodId: furraNow.id,
      uploadLinkId: furra.uploadLinks[0]!.id,
      status: "NEEDS_REVIEW",
      type: "INVOICE",
      supplierName: "Agro Lumi Sh.p.k.",
      supplierTaxNumber: "811234567",
      invoiceNumber: "F-2026/1150",
      invoiceDate: day("2026-11-21"),
      currency: "EUR",
      netAmount: dec("101.69"),
      vatAmount: dec("18.31"),
      totalAmount: dec("120.00"),
      fieldConfidence: JSON.stringify({
        type: 0.97, supplierName: 0.98, supplierTaxNumber: 0.96, invoiceNumber: 0.95, invoiceDate: 0.95,
        currency: 0.99, netAmount: 0.94, vatAmount: 0.93, totalAmount: 0.95,
      }),
    },
  });

  // D: Blerta's client, in Cyrillic. Arben must not be able to open it.
  const d = await prisma.document.create({
    data: {
      clientBusinessId: kafe.id,
      periodId: kafeNow.id,
      uploadLinkId: kafe.uploadLinks[0]!.id,
      status: "NEEDS_REVIEW",
      type: "INVOICE",
      supplierName: "Техно Вардар ДООЕЛ",
      supplierTaxNumber: "4030998123456",
      invoiceNumber: "0457/26",
      invoiceDate: day("2026-12-05"),
      currency: "MKD",
      netAmount: dec("3050.85"),
      vatAmount: dec("549.15"),
      totalAmount: dec("3600.00"),
      fieldConfidence: JSON.stringify({
        type: 0.95, supplierName: 0.91, supplierTaxNumber: 0.71, invoiceNumber: 0.9, invoiceDate: 0.94,
        currency: 0.97, netAmount: 0.92, vatAmount: 0.9, totalAmount: 0.93,
      }),
    },
  });

  for (const [doc, file] of [
    [a, "invoice-agro-lumi-1184.png"],
    [b, "invoice-agro-lumi-1150.png"],
    [c, "invoice-agro-lumi-1150.png"],
    [d, "invoice-tehno-vardar-0457.png"],
  ] as const) {
    await prisma.documentPage.create({
      data: { documentId: doc.id, pageNumber: 1, mimeType: "image/png", filePath: await copySample(doc.id, file) },
    });
  }

  // ---- Office 2: another office, to prove offices can't see each other's data ----
  const other = await prisma.office.create({
    data: {
      name: "Other Accounting Office",
      email: TEST_USERS.otherOwner,
      country: "MK",
      accountingProgram: "OTHER_EXCEL",
      subscription: { create: { plan: "START", status: "ACTIVE", documentLimit: 500 } },
    },
  });
  const otherOwner = await prisma.user.create({
    data: { officeId: other.id, name: "Other Owner", email: TEST_USERS.otherOwner, passwordHash, role: "OWNER" },
  });
  const otherClient = await prisma.clientBusiness.create({
    data: {
      officeId: other.id,
      name: "Other Client",
      taxNumber: "4000000000001",
      uploadLinks: { create: { token: "demo-other-client", createdById: otherOwner.id } },
    },
    include: { uploadLinks: true },
  });
  const otherPeriod = await prisma.period.create({ data: { clientBusinessId: otherClient.id, year, month } });
  const e = await prisma.document.create({
    data: {
      clientBusinessId: otherClient.id,
      periodId: otherPeriod.id,
      uploadLinkId: otherClient.uploadLinks[0]!.id,
      status: "NEEDS_REVIEW",
      extractionNote: "Seed document of another office.",
    },
  });
  await prisma.documentPage.create({
    data: { documentId: e.id, pageNumber: 1, mimeType: "image/png", filePath: await copySample(e.id, "invoice-tehno-vardar-0457.png") },
  });

  console.log("Seed: test users and documents created.");
  console.log(`  Password for every test user: ${TEST_PASSWORD}`);
  for (const [role, email] of Object.entries(TEST_USERS)) console.log(`  ${role.padEnd(12)} ${email}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
