import { z } from "zod";
import { TRANSFER_CATEGORY } from "@/lib/categories";
import { toDate, toDay } from "@/lib/dates";
import { round2, sum } from "@/lib/money";
import { f, notFound, route } from "@/lib/server/api";
import { adjust, checkEntry } from "@/lib/server/ledger";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  accountId: f.id, fileName: z.string().max(300).default("relevé"),
  rows: z.array(z.object({ date: f.day, description: f.text, rawLabel: z.string().max(1000), category: f.text, amount: f.money.refine((n) => round2(n) !== 0, "montant nul"), refund: z.boolean().default(false), livret: f.id.nullish() })).min(1).max(20_000),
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
    // Virement vers un livret, ou depuis lui : une seule opération, qui change aussi le solde du livret.
    const moved = new Map<string, number>();
    for (const r of rows) if (r.livret) moved.set(r.livret, round2((moved.get(r.livret) ?? 0) - r.amount));
    for (const [id, delta] of moved) {
      await checkEntry(tx, { type: "transfer", amount: 0, accountId, toAccountId: id });
      const livret = await tx.account.findUniqueOrThrow({ where: { id } });
      if (!livret.balanceAt) await tx.account.update({ where: { id }, data: { balanceAt: toDate(toDay(livret.updatedAt)) } });
      await adjust(tx, id, delta);
    }
    const data = rows.map((r) => ({ accountId, type: r.amount < 0 ? "expense" : "income", amount: Math.abs(round2(r.amount)), description: r.description, rawLabel: r.rawLabel, category: r.category, refund: r.refund && r.amount > 0, date: toDate(r.date), importBatchId: batch.id, toAccountId: null, ...(r.livret && { type: "transfer", category: TRANSFER_CATEGORY, refund: false, ...(r.amount < 0 ? { toAccountId: r.livret } : { accountId: r.livret, toAccountId: accountId }) }) }));
    for (let i = 0; i < data.length; i += 500) await tx.transaction.createMany({ data: data.slice(i, i + 500) });
    // Jour jusqu'auquel le solde est à jour : la fin du relevé, sauf s'il a été saisi plus récemment.
    const end = toDate(dates[dates.length - 1]), blank = account.balance === 0 && !(await tx.transaction.count({ where: { OR: [{ accountId, importBatchId: { not: batch.id } }, { toAccountId: accountId }] } }));
    const balanceAt = balance.mode === "set" || blank || !account.balanceAt || account.balanceAt < end ? end : account.balanceAt;
    await tx.account.update({ where: { id: accountId }, data: { balance: round2(next), balanceAt } });
    return { id: batch.id, imported: rows.length, from: dates[0], to: dates[dates.length - 1] };
  }, { timeout: 60_000 });
});
