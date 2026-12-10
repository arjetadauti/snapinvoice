import { Prisma } from "@prisma/client";

// Business rules from docs/rules-and-flows.md that are pure calculations.
// They live in the back end; the browser only shows their messages.

/** Rule 3: a field the AI is less sure about than this is shown in orange and must be confirmed. */
export const LOW_CONFIDENCE = 0.8;

/** Rule 4: net + VAT may differ from the total by at most this much (rounding). */
export const TOTAL_TOLERANCE = new Prisma.Decimal("0.02");

export const REVIEW_FIELDS = [
  "type",
  "supplierName",
  "supplierTaxNumber",
  "invoiceNumber",
  "invoiceDate",
  "currency",
  "netAmount",
  "vatAmount",
  "totalAmount",
] as const;
export type ReviewField = (typeof REVIEW_FIELDS)[number];

export function parseConfidence(json: string | null): Partial<Record<ReviewField, number>> {
  if (!json) return {};
  try {
    const value = JSON.parse(json);
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

/** Rule 3: which fields the accountant still has to confirm. */
export function lowConfidenceFields(json: string | null): ReviewField[] {
  const confidence = parseConfidence(json);
  return REVIEW_FIELDS.filter((f) => typeof confidence[f] === "number" && confidence[f]! < LOW_CONFIDENCE);
}

/** Rule 4: does net + VAT equal the total (within 2 cents)? */
export function totalsAddUp(net: Prisma.Decimal, vat: Prisma.Decimal, total: Prisma.Decimal): boolean {
  return net.plus(vat).minus(total).abs().lessThanOrEqualTo(TOTAL_TOLERANCE);
}

/** Rule 1: the month a document belongs to comes from its invoice date. */
export function periodOf(date: Date): { year: number; month: number } {
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}
