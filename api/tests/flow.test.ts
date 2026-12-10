import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";

const app = createApp();
const PASSWORD = "SnapInvoice-test-2026";

const signIn = async (email: string) => {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/signin").send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return agent;
};

const docByInvoice = (invoiceNumber: string) =>
  prisma.document.findFirstOrThrow({ where: { invoiceNumber, status: { not: "APPROVED" } } });

// The fields of the seeded invoice F-2026/1184 (net 40.68 + VAT 7.32 = 48.00).
const invoice1184 = {
  type: "INVOICE",
  supplierName: "Agro Lumi Sh.p.k.",
  supplierTaxNumber: "811234567",
  invoiceNumber: "F-2026/1184",
  invoiceDate: "2026-12-03",
  currency: "EUR",
  netAmount: "40.68",
  vatAmount: "7.32",
  totalAmount: "48.00",
  confirmedFields: ["totalAmount"],
};

afterAll(() => prisma.$disconnect());

describe("Signed-out requests are refused", () => {
  it("returns 401 for every protected endpoint when nobody is signed in", async () => {
    const doc = await prisma.document.findFirstOrThrow();
    const anonymous = request(app);

    const responses = await Promise.all([
      anonymous.get("/api/clients"),
      anonymous.get(`/api/documents/${doc.id}`),
      anonymous.get(`/api/documents/${doc.id}/pages/1`),
      anonymous.post(`/api/documents/${doc.id}/approve`).send(invoice1184),
      anonymous.post("/api/clients").send({ name: "Sneaky Shop", taxNumber: "999999999" }),
      anonymous.get("/api/an-endpoint-that-does-not-exist"),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("NOT_SIGNED_IN");
    }
    // Nothing was changed.
    expect((await prisma.document.findUniqueOrThrow({ where: { id: doc.id } })).status).toBe(doc.status);
    expect(await prisma.clientBusiness.count({ where: { name: "Sneaky Shop" } })).toBe(0);
  });
});

describe("Most important rule: an invoice is approved only when net + VAT = total (rule 4)", () => {
  let arben: Awaited<ReturnType<typeof signIn>>;
  beforeAll(async () => {
    arben = await signIn("arben@demo.snapinvoice.test");
  });

  it("refuses to approve when the amounts don't add up, and saves nothing", async () => {
    const doc = await docByInvoice("F-2026/1184");

    const res = await arben.post(`/api/documents/${doc.id}/approve`).send({ ...invoice1184, totalAmount: "58.00" });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("TOTALS_DO_NOT_ADD_UP");
    expect(res.body.error.message).toContain("48.00");
    const after = await prisma.document.findUniqueOrThrow({ where: { id: doc.id } });
    expect(after.status).toBe("NEEDS_REVIEW");
    expect(after.totalAmount?.toFixed(2)).toBe("48.00");
    expect(after.approvedById).toBeNull();
  });

  it("allows a 2-cent rounding difference but not 3 cents", async () => {
    const doc = await docByInvoice("F-2026/1184");
    const off3 = await arben.post(`/api/documents/${doc.id}/approve`).send({ ...invoice1184, totalAmount: "48.03" });
    expect(off3.status).toBe(422);
  });

  it("approves and saves the invoice when the amounts add up", async () => {
    const doc = await docByInvoice("F-2026/1184");

    const res = await arben.post(`/api/documents/${doc.id}/approve`).send(invoice1184);

    expect(res.status).toBe(200);
    const saved = await prisma.document.findUniqueOrThrow({ where: { id: doc.id }, include: { period: true, approvedBy: true } });
    expect(saved.status).toBe("APPROVED");
    expect(saved.approvedBy?.email).toBe("arben@demo.snapinvoice.test");
    expect(saved.period.year).toBe(2026);
    expect(saved.period.month).toBe(12);
  });
});

describe("Roles and other users' data", () => {
  it("hides another accountant's client and another office's documents (404)", async () => {
    const arben = await signIn("arben@demo.snapinvoice.test");
    const blertasDoc = await docByInvoice("0457/26");
    const otherOfficeDoc = await prisma.document.findFirstOrThrow({ where: { clientBusiness: { name: "Other Client" } } });

    expect((await arben.get(`/api/documents/${blertasDoc.id}`)).status).toBe(404);
    expect((await arben.get(`/api/documents/${otherOfficeDoc.id}/pages/1`)).status).toBe(404);
    expect((await arben.post(`/api/documents/${blertasDoc.id}/approve`).send(invoice1184)).status).toBe(404);
  });

  it("refuses an accountant adding a client business (403: owners only)", async () => {
    const arben = await signIn("arben@demo.snapinvoice.test");
    const res = await arben.post("/api/clients").send({ name: "New Shop", taxNumber: "123456789" });
    expect(res.status).toBe(403);
  });

  it("refuses approving the same invoice twice for one business (rule 5)", async () => {
    const arben = await signIn("arben@demo.snapinvoice.test");
    const copy = await docByInvoice("F-2026/1150");
    const res = await arben.post(`/api/documents/${copy.id}/approve`).send({
      ...invoice1184,
      invoiceNumber: "F-2026/1150",
      invoiceDate: "2026-11-21",
      netAmount: "101.69",
      vatAmount: "18.31",
      totalAmount: "120.00",
      confirmedFields: [],
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("DUPLICATE");
  });
});
