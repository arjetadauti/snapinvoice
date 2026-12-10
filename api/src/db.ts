import { PrismaClient } from "@prisma/client";

// One shared database client for the whole back end.
// SNAPINVOICE_DATABASE_URL lets the tests use their own SQLite file;
// normally the URL in prisma/schema.prisma is used.
const url = process.env.SNAPINVOICE_DATABASE_URL;
export const prisma = new PrismaClient(url ? { datasourceUrl: url } : undefined);
