import { z } from "zod";
import { isGeneric, merchantKey } from "@/lib/import";
import { normalize } from "@/lib/text";
import { ApiError, f, route } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

export const GET = route(async () => prisma.categoryRule.findMany({ orderBy: { pattern: "asc" } }));

/** Retient « ce commerçant va dans cette catégorie », et reclasse le passé si demandé. */
export const POST = route(async ({ body }) => {
  const { label, kind, category, applyToExisting } = await body(z.object({ label: f.text, kind: z.enum(["expense", "income"]), category: f.text, applyToExisting: z.boolean().default(false) }));
  const pattern = merchantKey(label);
  if (normalize(pattern).length < 2) throw new ApiError("Ce libellé est trop court pour servir de règle.");
  if (!(await prisma.category.findFirst({ where: { name: category, kind } }))) throw new ApiError("Cette catégorie n’existe plus.", 404);
  // Classer un chèque ne dit rien des autres.
  if (isGeneric(pattern)) return { updated: 0, pattern: null };
  return prisma.$transaction(async (tx) => {
    await tx.categoryRule.upsert({ where: { pattern_kind: { pattern, kind } }, update: { category }, create: { pattern, kind, category } });
    if (!applyToExisting) return { updated: 0, pattern };
    const txs = await tx.transaction.findMany({ where: { type: kind, refund: false, splitId: null, NOT: { category } }, select: { id: true, description: true } });
    const ids = txs.filter((t) => merchantKey(t.description) === pattern).map((t) => t.id);
    let updated = 0;
    for (let i = 0; i < ids.length; i += 500) updated += (await tx.transaction.updateMany({ where: { id: { in: ids.slice(i, i + 500) } }, data: { category } })).count;
    return { updated, pattern };
  });
});
