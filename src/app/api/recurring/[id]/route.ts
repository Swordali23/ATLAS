import { z } from "zod";
import { today, toDate, toDay } from "@/lib/dates";
import { resumeOn, type Frequency } from "@/lib/recurring";
import { f, notFound, route, withDates } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  accountId: f.id, type: z.enum(["income", "expense"]), amount: f.amount, description: f.text, category: f.text.nullable(),
  frequency: z.enum(["daily", "weekly", "biweekly", "monthly", "quarterly", "yearly"]), nextDue: f.day, startDate: f.day, isActive: z.boolean(), autoApply: z.boolean(), notes: f.longText.nullable(),
}).partial();

export const PATCH = route(async ({ params, body }) => {
  const input = await body(schema), before = await prisma.recurringTransaction.findUnique({ where: { id: params.id } });
  if (!before) throw notFound("Échéance");
  const data = withDates(input, "nextDue", "startDate");
  // Reprise après une pause : les mois sautés ne sont pas enregistrés.
  if (input.isActive && !before.isActive && !input.nextDue) data.nextDue = toDate(resumeOn(toDay(before.nextDue), before.frequency as Frequency, today(), Number(toDay(before.startDate).slice(8))));
  return prisma.recurringTransaction.update({ where: { id: params.id }, data });
});
export const DELETE = route(async ({ params }) => { await prisma.recurringTransaction.delete({ where: { id: params.id } }); });
