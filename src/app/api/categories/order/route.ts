import { z } from "zod";
import { f, route } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

export const POST = route(async ({ body }) => {
  const { ids } = await body(z.object({ ids: z.array(f.id).max(500) }));
  await prisma.$transaction(ids.map((id, i) => prisma.category.update({ where: { id }, data: { sortOrder: i + 1 } })));
});
