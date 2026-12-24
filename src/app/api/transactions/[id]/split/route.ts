import { randomUUID } from "node:crypto";
import { z } from "zod";
import { round2, sum } from "@/lib/money";
import { ApiError, f, notFound, route } from "@/lib/server/api";
import type { Tx } from "@/lib/server/ledger";
import { prisma } from "@/lib/prisma";

/** Les parties d'un paiement, la première d'abord. Une opération simple est sa seule partie. */
async function partsOf(tx: Tx, id: string) {
  const one = await tx.transaction.findUnique({ where: { id }, include: { account: { select: { currency: true } } } });
  if (!one) throw notFound("Opération");
  if (one.type === "transfer" || one.refund) throw new ApiError("Seuls une dépense ou un revenu se répartissent entre plusieurs catégories.");
  const parts = one.splitId ? await tx.transaction.findMany({ where: { splitId: one.splitId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }) : [one];
  return { one, parts, total: sum(parts.map((p) => p.amount)) };
}

export const GET = route(async ({ params }) => {
  const { one, parts, total } = await partsOf(prisma, params.id);
  return { total, currency: one.account.currency, kind: one.type as "expense" | "income", parts: parts.map((p) => ({ category: p.category, amount: p.amount })) };
});

/** Répartit un paiement. Le total ne change pas, donc le solde du compte non plus. Une seule partie : la répartition est défaite. */
export const PUT = route(async ({ params, body }) => {
  const input = await body(z.object({ parts: z.array(z.object({ category: f.text, amount: f.amount })).min(1).max(20) }));
  return prisma.$transaction(async (tx) => {
    const { one, parts: old, total } = await partsOf(tx, params.id);
    const wanted = new Map<string, number>();
    for (const p of input.parts) wanted.set(p.category, round2((wanted.get(p.category) ?? 0) + p.amount));
    const parts = [...wanted].map(([category, amount]) => ({ category, amount }));
    if (sum(parts.map((p) => p.amount)) !== total) throw new ApiError("La somme des parties doit être égale au montant payé.");
    if (parts.some((p) => p.amount <= 0)) throw new ApiError("Chaque partie doit avoir un montant.");
    if ((await tx.category.count({ where: { kind: one.type, name: { in: parts.map((p) => p.category) } } })) !== parts.length) throw new ApiError("Une de ces catégories n’existe plus.", 404);
    const [first] = old, split = parts.length > 1;
    const mark = { splitId: split ? one.splitId ?? randomUUID() : null, splitTotal: split ? first.splitTotal ?? total : null };
    await tx.transaction.deleteMany({ where: { id: { in: old.slice(1).map((p) => p.id) } } });
    await tx.transaction.update({ where: { id: first.id }, data: { ...parts[0], ...mark } });
    await tx.transaction.createMany({ data: parts.slice(1).map((p, i) => ({ ...p, ...mark, accountId: first.accountId, type: first.type, description: first.description, rawLabel: first.rawLabel, date: first.date, importBatchId: first.importBatchId, createdAt: new Date(first.createdAt.getTime() + i + 1) })) }); // l'ordre de saisie est gardé
    return { parts: parts.length };
  });
});
