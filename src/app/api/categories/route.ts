import { z } from "zod";
import { DEFAULT_CATEGORIES } from "@/lib/categories";
import { ApiError, f, route } from "@/lib/server/api";
import { listCategories } from "@/lib/server/queries";
import { prisma } from "@/lib/prisma";

export const GET = route(async () => listCategories());

const schema = z.object({ name: f.text.max(40), kind: z.enum(["expense", "income"]), icon: f.icon.default("tag"), color: f.color.default("blue"), isNeutral: z.boolean().default(false), rollover: z.boolean().default(false) });

export const POST = route(async ({ body }) => {
  const data = await body(schema);
  const same = (await prisma.category.findMany({ where: { kind: data.kind } })).find((c) => c.name.toLowerCase() === data.name.toLowerCase());
  if (same && !same.isArchived) throw new ApiError(`La catégorie « ${same.name} » existe déjà.`, 409);
  if (same) return prisma.category.update({ where: { id: same.id }, data: { ...data, isArchived: false } });
  const last = await prisma.category.aggregate({ _max: { sortOrder: true } });
  // Une catégorie par défaut supprimée puis recréée retrouve son classement automatique.
  const free = DEFAULT_CATEGORIES.some((c) => c.kind === data.kind && c.name === data.name) && !(await prisma.category.findFirst({ where: { slug: data.name, kind: data.kind } }));
  return prisma.category.create({ data: { ...data, slug: free ? data.name : null, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
});
