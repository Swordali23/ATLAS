import { route, withDates } from "@/lib/server/api";
import { loanSchema } from "@/lib/server/schemas";
import { listLoans } from "@/lib/server/wealth";
import { prisma } from "@/lib/prisma";
export const GET = route(async () => listLoans());
export const POST = route(async ({ body }) => prisma.loan.create({ data: withDates(await body(loanSchema), "startDate") }));
