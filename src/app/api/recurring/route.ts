import { z } from "zod";
import { addMonths, monthStart, today, toDate, toDay } from "@/lib/dates";
import { detectRecurring, type Frequency } from "@/lib/recurring";
import { merchantKey } from "@/lib/import";
import { f, route, withDates } from "@/lib/server/api";
import { neutralLookup } from "@/lib/server/queries";
import { prisma } from "@/lib/prisma";

const include = { account: { select: { name: true, color: true, currency: true } } };

export const GET = route(async () => {
  const [items, txs, dismissed, isNeutral] = await Promise.all([
    prisma.recurringTransaction.findMany({ include, orderBy: { nextDue: "asc" } }),
    prisma.transaction.findMany({ where: { date: { gte: toDate(monthStart(addMonths(today().slice(0, 7), -14))) }, type: { in: ["income", "expense"] } } }),
    prisma.setting.findUnique({ where: { key: "recurring:dismissed" } }), neutralLookup(),
  ]);
  const hidden = new Set<string>(dismissed ? JSON.parse(dismissed.value) : []);
  const known = new Set(items.map((i) => `${i.type}:${merchantKey(i.description)}`));
  const detected = detectRecurring(txs.map((t) => ({ ...t, date: toDay(t.date) })), today())
    .filter((d) => !hidden.has(d.key) && !known.has(d.key) && !(isNeutral(d.category, d.type) && d.category !== "Épargne"));
  return {
    items: items.map((i) => ({ ...i, type: i.type as "income" | "expense", frequency: i.frequency as Frequency, startDate: toDay(i.startDate), nextDue: toDay(i.nextDue), lastApplied: i.lastApplied ? toDay(i.lastApplied) : null })),
    detected,
  };
});

const schema = z.object({
  accountId: f.id, type: z.enum(["income", "expense"]), amount: f.positive, description: f.text, category: f.text.nullish(),
  frequency: z.enum(["daily", "weekly", "biweekly", "monthly", "quarterly", "yearly"]), startDate: f.day, autoApply: z.boolean().default(true), notes: f.longText.nullish(),
});

export const POST = route(async ({ body }) => {
  const data = withDates(await body(schema), "startDate");
  return prisma.recurringTransaction.create({ data: { ...data, nextDue: data.startDate }, include });
});
