import { z } from "zod";
import { round2 } from "@/lib/money";
import { toDate } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { f, route } from "@/lib/server/api";
import { checkEntry, moveBalances } from "@/lib/server/ledger";

const schema = z.object({
  items: z.array(z.object({
    id: f.id, accountId: f.id, toAccountId: f.id.nullable(), type: z.enum(["income", "expense", "transfer"]), amount: f.amount,
    description: z.string().min(1).max(500), rawLabel: z.string().max(2000).nullable(), category: f.text, date: f.day,
    notes: z.string().max(5000).nullable(), importBatchId: f.id.nullable(), refund: z.boolean().default(false), splitId: f.id.nullable().default(null), splitTotal: z.number().positive().nullable().default(null), createdAt: z.iso.datetime(),
  })).min(1).max(5000),
});

/** Remet des opérations qu'on vient de supprimer, soldes compris. Un double clic ne les remet pas deux fois. */
export const POST = route(async ({ body }) => {
  const { items } = await body(schema);
  return prisma.$transaction(async (tx) => {
    const there = new Set((await tx.transaction.findMany({ where: { id: { in: items.map((i) => i.id) } }, select: { id: true } })).map((t) => t.id));
    const batches = new Set((await tx.importBatch.findMany({ select: { id: true } })).map((b) => b.id));
    const back = items.filter((i) => !there.has(i.id)).map((i) => ({ ...i, amount: round2(i.amount), date: toDate(i.date), createdAt: new Date(i.createdAt), importBatchId: i.importBatchId && batches.has(i.importBatchId) ? i.importBatchId : null }));
    for (const pair of new Map(back.map((i) => [`${i.type}|${i.accountId}|${i.toAccountId}`, i])).values()) await checkEntry(tx, pair);
    await tx.transaction.createMany({ data: back });
    await moveBalances(tx, back);
    return { restored: back.length };
  }, { timeout: 30_000 });
});
