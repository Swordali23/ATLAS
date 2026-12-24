import { round2, sum } from "@/lib/money";
import { notFound, route } from "@/lib/server/api";
import { adjust } from "@/lib/server/ledger";
import { prisma } from "@/lib/prisma";

/** Annule un import : retire ses opérations et rétablit le solde. */
export const DELETE = route(async ({ params }) => prisma.$transaction(async (tx) => {
  const batch = await tx.importBatch.findUnique({ where: { id: params.id }, include: { transactions: true } });
  if (!batch) throw notFound("Import");
  // Les opérations déjà supprimées ou corrigées depuis ont ajusté le solde elles-mêmes.
  const signed = (t: { type: string; amount: number }) => (t.type === "income" ? t.amount : -t.amount);
  const still = sum(batch.transactions.filter((t) => t.accountId === batch.accountId).map(signed));
  const applied = batch.importedTotal ?? still;
  await adjust(tx, batch.accountId, -round2(batch.balanceDelta - applied + still));
  for (const t of batch.transactions.filter((t) => t.accountId !== batch.accountId)) await adjust(tx, t.accountId, -signed(t));
  // Ligne transformée en virement depuis : le compte d'arrivée avait été crédité.
  for (const t of batch.transactions) if (t.type === "transfer" && t.toAccountId) await adjust(tx, t.toAccountId, -t.amount);
  const r = await tx.transaction.deleteMany({ where: { importBatchId: batch.id } });
  await tx.importBatch.delete({ where: { id: batch.id } });
  return { deleted: r.count };
}));
