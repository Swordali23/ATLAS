import { z } from "zod";
import { FALLBACK_CATEGORY, isBuiltIn } from "@/lib/categories";
import { ApiError, f, notFound, route } from "@/lib/server/api";
import { ofKind } from "@/lib/server/queries";
import { prisma } from "@/lib/prisma";

const schema = z.object({ name: f.text.max(40), icon: f.icon, color: f.color, isNeutral: z.boolean(), rollover: z.boolean(), isArchived: z.boolean() }).partial();

export const PATCH = route(async ({ params, body }) => {
  const data = await body(schema);
  const c = await prisma.category.findUnique({ where: { id: params.id } });
  if (!c) throw notFound("Catégorie");
  if (c.name === FALLBACK_CATEGORY && (data.isArchived || (data.name && data.name !== c.name))) throw new ApiError("« Autre » accueille les opérations sans catégorie : elle ne peut être ni renommée ni masquée.");
  return prisma.$transaction(async (tx) => {
    if (data.name && data.name !== c.name) {
      const same = (await tx.category.findMany({ where: { kind: c.kind, NOT: { id: c.id } } })).find((x) => x.name.toLowerCase() === data.name!.toLowerCase());
      if (same) throw new ApiError(`La catégorie « ${same.name} » existe déjà.`, 409);
      const where = { category: c.name };
      await tx.transaction.updateMany({ where: { ...where, ...ofKind(c.kind) }, data: { category: data.name } });
      await tx.recurringTransaction.updateMany({ where: { ...where, type: c.kind }, data: { category: data.name } });
      await tx.categoryRule.updateMany({ where: { ...where, kind: c.kind }, data: { category: data.name } });
    }
    return tx.category.update({ where: { id: c.id }, data });
  });
});

/** Supprime une catégorie ; ses opérations passent dans `moveTo` (« Autre » par défaut). */
export const DELETE = route(async ({ params, query }) => {
  const c = await prisma.category.findUnique({ where: { id: params.id } });
  if (!c) throw notFound("Catégorie");
  if (c.name === FALLBACK_CATEGORY) throw new ApiError("« Autre » accueille les opérations sans catégorie : elle ne peut pas être supprimée.");
  if (isBuiltIn(c)) throw new ApiError(`« ${c.name} » sert à ne pas compter comme dépense l’argent que vous déplacez : elle ne peut pas être supprimée. Vous pouvez la renommer.`);
  const moveTo = query.get("moveTo") || FALLBACK_CATEGORY;
  if (moveTo === c.name || !(await prisma.category.findFirst({ where: { name: moveTo, kind: c.kind } }))) throw new ApiError("Choisissez une autre catégorie pour accueillir les opérations.");
  const [moved] = await prisma.$transaction([
    prisma.transaction.updateMany({ where: { category: c.name, ...ofKind(c.kind) }, data: { category: moveTo } }),
    prisma.recurringTransaction.updateMany({ where: { category: c.name, type: c.kind }, data: { category: moveTo } }),
    prisma.categoryRule.deleteMany({ where: { category: c.name, kind: c.kind } }),
    prisma.category.delete({ where: { id: c.id } }),
  ]);
  return { moved: moved.count };
});
