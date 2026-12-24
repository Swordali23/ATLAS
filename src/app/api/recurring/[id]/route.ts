import { z } from "zod";
import { f, route, withDates } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  accountId: f.id, type: z.enum(["income", "expense"]), amount: f.positive, description: f.text, category: f.text.nullable(),
  frequency: z.enum(["daily", "weekly", "biweekly", "monthly", "quarterly", "yearly"]), nextDue: f.day, startDate: f.day, isActive: z.boolean(), autoApply: z.boolean(), notes: f.longText.nullable(),
}).partial();

export const PATCH = route(async ({ params, body }) => prisma.recurringTransaction.update({ where: { id: params.id }, data: withDates(await body(schema), "nextDue", "startDate") }));
export const DELETE = route(async ({ params }) => { await prisma.recurringTransaction.delete({ where: { id: params.id } }); });
