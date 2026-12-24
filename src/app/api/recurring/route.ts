import { z } from "zod";
import { addMonths, monthStart, today, toDate, toDay } from "@/lib/dates";
import { detectRecurring, type Frequency } from "@/lib/recurring";
import { joinSplits } from "@/lib/report";
import { merchantKey } from "@/lib/import";
import { f, route, withDates } from "@/lib/server/api";
import { euroConverter, neutralLookup } from "@/lib/server/queries";
import { prisma } from "@/lib/prisma";

const include = { account: { select: { name: true, color: true, currency: true } } };

export const GET = route(async () => {
  const [items, txs, dismissed, isNeutral, euros] = await Promise.all([
    prisma.recurringTransaction.findMany({ include, orderBy: { nextDue: "asc" } }),
    prisma.transaction.findMany({ where: { date: { gte: toDate(monthStart(addMonths(today().slice(0, 7), -14))) }, type: { in: ["income", "expense"] } } }),
    prisma.setting.findUnique({ where: { key: "recurring:dismissed" } }), neutralLookup(), euroConverter(),
  ]);
  const hidden = new Set<string>(dismissed ? JSON.parse(dismissed.value) : []);
  const known = new Set(items.map((i) => `${i.type}:${merchantKey(i.description)}`));
  const detected = detectRecurring(joinSplits(txs.filter((t) => !t.refund)).map((t) => ({ ...t, date: toDay(t.date) })), today())
    .filter((d) => !hidden.has(d.key) && !known.has(d.key) && isNeutral(d.category, d.type) !== true);
  // Dernier paiement retrouvé dans les opérations, pour ne pas compter deux fois une échéance déjà passée.
  const seen = new Map<string, string>();
  for (const t of txs) { const k = `${t.accountId}|${t.type}|${merchantKey(t.description)}`, d = toDay(t.date); if (d > (seen.get(k) ?? "")) seen.set(k, d); }
  return {
    items: items.map((i) => ({ ...i, euros: euros(i.amount, i.account.currency), lastSeen: seen.get(`${i.accountId}|${i.type}|${merchantKey(i.description)}`) ?? null, type: i.type as "income" | "expense", frequency: i.frequency as Frequency, startDate: toDay(i.startDate), nextDue: toDay(i.nextDue), lastApplied: i.lastApplied ? toDay(i.lastApplied) : null })),
    detected,
  };
});

const schema = z.object({
  accountId: f.id, type: z.enum(["income", "expense"]), amount: f.amount, description: f.text, category: f.text.nullish(),
  frequency: z.enum(["daily", "weekly", "biweekly", "monthly", "quarterly", "yearly"]), startDate: f.day, autoApply: z.boolean().default(true), notes: f.longText.nullish(),
});

export const POST = route(async ({ body }) => {
  const data = withDates(await body(schema), "startDate");
  return prisma.recurringTransaction.create({ data: { ...data, nextDue: data.startDate }, include });
});
