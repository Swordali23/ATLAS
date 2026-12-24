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
  if (parts.some((p) => p.refund)) throw new ApiError("Une partie de ce paiement est un remboursement. Classez-la d’abord dans une catégorie de revenu.");
  return { one, parts, total: sum(parts.map((p) => p.amount)) };
}

export const GET = route(async ({ params }) => {
  const { one, parts, total } = await partsOf(prisma, params.id);
  return { total, currency: one.account.currency, kind: one.type as "expense" | "income", parts: parts.map((p) => ({ id: p.id, category: p.category, amount: p.amount })) };
});

/** Répartit un paiement. Le total ne change pas, donc le solde du compte non plus. Une seule partie : la répartition est défaite. */
export const PUT = route(async ({ params, body }) => {
  const input = await body(z.object({ parts: z.array(z.object({ id: f.id.optional(), category: f.text, amount: f.amount })).min(1).max(20) }));
  return prisma.$transaction(async (tx) => {
    const { one, parts: old, total } = await partsOf(tx, params.id);
    const parts = input.parts.map((p, i) => ({ ...p, amount: round2(p.amount), id: p.id ?? (i ? undefined : old[0].id) }));
    if (parts.some((p) => p.amount <= 0)) throw new ApiError("Chaque partie doit avoir un montant.");
    if (sum(parts.map((p) => p.amount)) !== total) throw new ApiError("La somme des parties doit être égale au montant payé.");
    const names = new Set(parts.map((p) => p.category)), kept = new Set(parts.flatMap((p) => p.id ?? []));
    if (names.size < parts.length) throw new ApiError("Une catégorie est choisie deux fois : réunissez les deux montants.");
    if (kept.size < parts.filter((p) => p.id).length || [...kept].some((id) => !old.some((o) => o.id === id))) throw new ApiError("Cette répartition a changé entre-temps. Rouvrez-la.", 409);
    if ((await tx.category.count({ where: { kind: one.type, name: { in: [...names] } } })) !== parts.length) throw new ApiError("Une de ces catégories n’existe plus.", 404);
    // Les parties gardées le sont avec leur note et leur libellé ; la note d'une partie retirée passe à la première.
    const first = old.find((o) => o.id === parts[0].id) ?? old[0], gone = old.filter((o) => !kept.has(o.id));
    const paid = first.splitTotal ?? total, split = parts.length > 1;
    // Une partie sortie du paiement entre-temps : on retient encore le montant du relevé, pour le reconnaître.
    const mark = { splitId: split ? one.splitId ?? randomUUID() : null, splitTotal: split || (first.rawLabel && paid !== total) ? paid : null };
    await tx.transaction.deleteMany({ where: { id: { in: gone.map((p) => p.id) } } });
    const last = Math.max(...old.map((o) => o.createdAt.getTime()));
    for (const [i, { id, category, amount }] of parts.entries()) {
      if (id) await tx.transaction.update({ where: { id }, data: { category, amount, ...mark, ...(id === first.id && gone.length && { notes: [first.notes, ...gone.map((g) => g.notes)].filter(Boolean).join("\n") || null }) } });
      // Créées dans l'ordre de saisie, pour le retrouver.
      else await tx.transaction.create({ data: { category, amount, ...mark, accountId: first.accountId, type: first.type, description: first.description, rawLabel: first.rawLabel, date: first.date, importBatchId: first.importBatchId, createdAt: new Date(last + i) } });
    }
    return { parts: parts.length };
  });
});
