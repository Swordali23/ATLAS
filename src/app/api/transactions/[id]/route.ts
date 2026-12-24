import { z } from "zod";
import { round2 } from "@/lib/money";
import { f, notFound, route, withDates } from "@/lib/server/api";
import { checkEntry, moveBalances } from "@/lib/server/ledger";
import { serializeTx, TX_INCLUDE } from "@/lib/server/queries";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  accountId: f.id, toAccountId: f.id.nullable(), type: z.enum(["income", "expense", "transfer"]), amount: f.amount,
  description: f.text, category: f.text, date: f.day, notes: f.longText.nullable(), refund: z.boolean(),
}).partial();

export const PATCH = route(async ({ params, body }) => {
  const input = withDates(await body(schema), "date");
  const updated = await prisma.$transaction(async (tx) => {
    const old = await tx.transaction.findUnique({ where: { id: params.id } });
    if (!old) throw notFound("Opération");
    const next = { ...old, ...input };
    next.amount = round2(next.amount);
    if (next.type !== "transfer") next.toAccountId = null;
    if (next.type !== "income") next.refund = false;
    // Changée de compte ou de sens, une partie ne fait plus partie du paiement réparti.
    if (next.accountId !== old.accountId || next.type !== old.type) { next.splitId = null; next.splitTotal = null; }
    const moves = (["type", "amount", "accountId", "toAccountId"] as const).some((k) => next[k] !== old[k]);
    if (moves) {
      await checkEntry(tx, next);
      await moveBalances(tx, [old], -1);
      await moveBalances(tx, [next]);
    }
    // La date est celle du paiement entier. Saisi à la main, son montant suit celui de ses parties.
    if (next.splitId && (next.date.getTime() !== old.date.getTime() || (next.amount !== old.amount && !old.rawLabel))) {
      if (!old.rawLabel && next.splitTotal !== null) next.splitTotal = round2(next.splitTotal + next.amount - old.amount);
      await tx.transaction.updateMany({ where: { splitId: next.splitId }, data: { date: next.date, splitTotal: next.splitTotal } });
    }
    return tx.transaction.update({
      where: { id: old.id }, include: TX_INCLUDE,
      data: { type: next.type, amount: next.amount, accountId: next.accountId, toAccountId: next.toAccountId, description: next.description, category: next.category, date: next.date, notes: next.notes || null, refund: next.refund, splitId: next.splitId, splitTotal: next.splitTotal },
    });
  });
  return serializeTx(updated);
});
