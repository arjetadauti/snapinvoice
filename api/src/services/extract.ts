import fs from "node:fs/promises";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db.js";
import { env } from "../env.js";
import { originalPath } from "./storage.js";
import type { ReviewField } from "./rules.js";

// Flow 1, step 3: AI reads the uploaded invoice and fills in the fields.
// It runs in the background after the upload and never approves anything:
// the accountant always checks the result (rule 2).

const field = <T extends z.ZodType>(value: T) =>
  z.object({
    value: value.nullable().describe("null when the field is not on the document or not readable"),
    confidence: z.number().describe("0 to 1: how sure you are that the value is exactly right"),
  });

const ExtractionSchema = z.object({
  document_type: field(z.enum(["INVOICE", "RECEIPT", "CREDIT_NOTE", "OTHER"])),
  supplier_name: field(z.string()),
  supplier_tax_number: field(z.string().describe("NUI, EDB or VAT number of the supplier, digits as printed")),
  invoice_number: field(z.string()),
  invoice_date: field(z.string().describe("YYYY-MM-DD")),
  currency: field(z.string().describe("ISO code, e.g. EUR or MKD")),
  net_amount: field(z.string().describe("amount without VAT, digits with a dot as decimal separator, e.g. 1234.50")),
  vat_amount: field(z.string().describe("total VAT, same format")),
  total_amount: field(z.string().describe("amount to pay including VAT, same format")),
});

const INSTRUCTIONS = `You read invoices and receipts for accountants in Kosovo and North Macedonia.
Documents may be in Albanian, Macedonian (Cyrillic), Serbian or English, printed or handwritten, photographed with a phone.
Extract the header fields exactly as printed. Do not calculate or guess values that are not on the document: use null instead.
Write supplier names as printed, keeping Cyrillic letters. Amounts use a dot as decimal separator and no thousands separators.
Give each field an honest confidence between 0 and 1. Use a low confidence for blurry, handwritten or ambiguous values.`;

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // Claude's per-image limit

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

const toDecimal = (v: string | null) => {
  if (!v || !/^-?\d+(\.\d+)?$/.test(v)) return null;
  return new Prisma.Decimal(v);
};
const toDate = (v: string | null) => {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};

async function finish(documentId: string, data: Prisma.DocumentUpdateInput) {
  // Only update documents still being read; never overwrite the accountant's work.
  await prisma.document.updateMany({
    where: { id: documentId, status: "PROCESSING" },
    data: data as Prisma.DocumentUpdateManyMutationInput,
  });
}

export async function extractDocument(documentId: string): Promise<void> {
  const page = await prisma.documentPage.findFirst({ where: { documentId, pageNumber: 1 } });
  if (!page) return;

  const bytes = await fs.readFile(originalPath(page.filePath));
  if (page.mimeType !== "application/pdf" && bytes.length > MAX_IMAGE_BYTES) {
    await finish(documentId, {
      status: "NEEDS_REVIEW",
      extractionNote: "The photo is too large to read automatically. Please type the fields.",
    });
    return;
  }

  const data = bytes.toString("base64");
  const source: Anthropic.Beta.BetaContentBlockParam =
    page.mimeType === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
      : {
          type: "image",
          source: { type: "base64", media_type: page.mimeType as "image/jpeg" | "image/png" | "image/webp", data },
        };

  try {
    const response = await getClient().beta.messages.parse({
      model: env.aiModel,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default", // if the model declines, the API retries on a fallback model
      output_config: { effort: "medium", format: betaZodOutputFormat(ExtractionSchema) },
      system: INSTRUCTIONS,
      messages: [{ role: "user", content: [source, { type: "text", text: "Read this document." }] }],
    });

    const out = response.parsed_output;
    if (response.stop_reason === "refusal" || !out) {
      await finish(documentId, {
        status: "NEEDS_REVIEW",
        extractionNote: "SnapInvoice could not read this document. Please type the fields.",
      });
      return;
    }

    const confidence: Partial<Record<ReviewField, number>> = {
      type: out.document_type.confidence,
      supplierName: out.supplier_name.confidence,
      supplierTaxNumber: out.supplier_tax_number.confidence,
      invoiceNumber: out.invoice_number.confidence,
      invoiceDate: out.invoice_date.confidence,
      currency: out.currency.confidence,
      netAmount: out.net_amount.confidence,
      vatAmount: out.vat_amount.confidence,
      totalAmount: out.total_amount.confidence,
    };

    await finish(documentId, {
      status: "NEEDS_REVIEW",
      type: out.document_type.value ?? "INVOICE",
      supplierName: out.supplier_name.value,
      supplierTaxNumber: out.supplier_tax_number.value,
      invoiceNumber: out.invoice_number.value,
      invoiceDate: toDate(out.invoice_date.value),
      currency: out.currency.value?.toUpperCase() ?? null,
      netAmount: toDecimal(out.net_amount.value),
      vatAmount: toDecimal(out.vat_amount.value),
      totalAmount: toDecimal(out.total_amount.value),
      fieldConfidence: JSON.stringify(confidence),
      extractionNote: null,
    });
  } catch (err) {
    const message =
      err instanceof Anthropic.AuthenticationError
        ? "Automatic reading is not set up (the API key was refused). Please type the fields."
        : err instanceof Anthropic.RateLimitError
          ? "Automatic reading is busy right now. Please type the fields."
          : "Automatic reading failed for this document. Please type the fields.";
    if (!(err instanceof Anthropic.APIError)) console.error("Extraction failed", err);
    await finish(documentId, { status: "NEEDS_REVIEW", extractionNote: message });
  }
}
