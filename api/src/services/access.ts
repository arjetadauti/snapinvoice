import type { Prisma } from "@prisma/client";

// Data access rules, applied inside every database query (not only in the UI):
// - everyone only sees their own office
// - an OWNER sees every client business of the office
// - an ACCOUNTANT sees only the client businesses assigned to them
export function clientsVisibleTo(user: Express.User): Prisma.ClientBusinessWhereInput {
  return {
    officeId: user.officeId,
    ...(user.role === "ACCOUNTANT" ? { assignments: { some: { userId: user.id } } } : {}),
  };
}

export function documentsVisibleTo(user: Express.User): Prisma.DocumentWhereInput {
  return { clientBusiness: clientsVisibleTo(user) };
}
