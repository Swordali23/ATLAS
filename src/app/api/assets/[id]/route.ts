import { route, withDates } from "@/lib/server/api";
import { assetSchema } from "@/lib/server/schemas";
import { correction } from "@/lib/server/wealth";
import { prisma } from "@/lib/prisma";
export const PATCH = route(async ({ params, patch }) => {
  const data = withDates(await patch(assetSchema), "purchaseDate", "valuedAt"), where = { id: params.id };
  return prisma.asset.update({ where, data: { ...data, ...correction(await prisma.asset.findUnique({ where }), data) } });
});
export const DELETE = route(async ({ params }) => { await prisma.asset.delete({ where: { id: params.id } }); });
