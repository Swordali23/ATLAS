import { z } from "zod";
import { round2 } from "@/lib/money";
import { f, notFound, route, withDates } from "@/lib/server/api";
import { checkEntry, moveBalances } from "@/lib/server/ledger";
import { serializeTx, TX_INCLUDE } from "@/lib/server/queries";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  accountId: f.id, toAccountId: f.id.nullable(), type: z.enum(["income", "expense", "transfer"]), amount: f.positive,
  description: f.text, category: f.text, date: f.day, notes: f.longText.nullable(),
}).partial();

export const PATCH = route(async ({ params, body }) => {
  const input = withDates(await body(schema), "date");
  const updated = await prisma.$transaction(async (tx) => {
    const old = await tx.transaction.findUnique({ where: { id: params.id } });
    if (!old) throw notFound("Opération");
    const next = { ...old, ...input };
    next.amount = round2(next.amount);
    if (next.type !== "transfer") next.toAccountId = null;
    const moves = (["type", "amount", "accountId", "toAccountId"] as const).some((k) => next[k] !== old[k]);
    if (moves) {
      await checkEntry(tx, next);
      await moveBalances(tx, [old], -1);
      await moveBalances(tx, [next]);
    }
    return tx.transaction.update({
      where: { id: old.id }, include: TX_INCLUDE,
      data: { type: next.type, amount: next.amount, accountId: next.accountId, toAccountId: next.toAccountId, description: next.description, category: next.category, date: next.date, notes: next.notes || null },
    });
  });
  return serializeTx(updated);
});

export const DELETE = route(async ({ params }) => {
  await prisma.$transaction(async (tx) => {
    const old = await tx.transaction.findUnique({ where: { id: params.id } });
    if (!old) throw notFound("Opération");
    await moveBalances(tx, [old], -1);
    await tx.transaction.delete({ where: { id: old.id } });
  });
});
