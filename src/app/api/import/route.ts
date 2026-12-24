import { z } from "zod";
import { toDate } from "@/lib/dates";
import { round2, sum } from "@/lib/money";
import { f, notFound, route } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  accountId: f.id, fileName: z.string().max(300).default("relevé"),
  rows: z.array(z.object({ date: f.day, description: f.text, rawLabel: z.string().max(1000), category: f.text, amount: f.money.refine((n) => round2(n) !== 0, "montant nul"), refund: z.boolean().default(false) })).min(1).max(20_000),
  // Le solde du compte est ajusté avec les opérations, laissé tel quel, ou fixé.
  balance: z.union([z.object({ mode: z.literal("add") }), z.object({ mode: z.literal("keep") }), z.object({ mode: z.literal("set"), value: f.money })]),
});

export const POST = route(async ({ body }) => {
  const { accountId, fileName, rows, balance } = await body(schema);
  const dates = rows.map((r) => r.date).sort();
  return prisma.$transaction(async (tx) => {
    const account = await tx.account.findUnique({ where: { id: accountId } });
    if (!account) throw notFound("Compte");
    const total = sum(rows.map((r) => r.amount));
    const next = balance.mode === "add" ? account.balance + total : balance.mode === "set" ? balance.value : account.balance;
    const balanceDelta = round2(next - account.balance);
    const batch = await tx.importBatch.create({ data: { accountId, fileName, periodStart: toDate(dates[0]), periodEnd: toDate(dates[dates.length - 1]), count: rows.length, balanceDelta, importedTotal: total } });
    const data = rows.map((r) => ({ accountId, type: r.amount < 0 ? "expense" : "income", amount: Math.abs(round2(r.amount)), description: r.description, rawLabel: r.rawLabel, category: r.category, refund: r.refund && r.amount > 0, date: toDate(r.date), importBatchId: batch.id }));
    for (let i = 0; i < data.length; i += 500) await tx.transaction.createMany({ data: data.slice(i, i + 500) });
    await tx.account.update({ where: { id: accountId }, data: { balance: round2(next) } });
    return { id: batch.id, imported: rows.length, from: dates[0], to: dates[dates.length - 1] };
  }, { timeout: 60_000 });
});
