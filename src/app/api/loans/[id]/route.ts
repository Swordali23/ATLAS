import { route, withDates } from "@/lib/server/api";
import { loanSchema } from "@/lib/server/schemas";
import { prisma } from "@/lib/prisma";
export const PATCH = route(async ({ params, body }) => prisma.loan.update({ where: { id: params.id }, data: withDates(await body(loanSchema.partial()), "startDate") }));
export const DELETE = route(async ({ params }) => { await prisma.loan.delete({ where: { id: params.id } }); });
