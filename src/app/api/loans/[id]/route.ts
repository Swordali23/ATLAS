import { route, withDates } from "@/lib/server/api";
import { loanSchema } from "@/lib/server/schemas";
import { prisma } from "@/lib/prisma";
export const PATCH = route(async ({ params, patch }) => prisma.loan.update({ where: { id: params.id }, data: withDates(await patch(loanSchema), "startDate") }));
export const DELETE = route(async ({ params }) => { await prisma.loan.delete({ where: { id: params.id } }); });
