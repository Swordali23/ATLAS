import { route, withDates } from "@/lib/server/api";
import { correction } from "@/lib/server/wealth";
import { realEstateSchema } from "@/lib/server/schemas";
import { prisma } from "@/lib/prisma";
export const PATCH = route(async ({ params, patch }) => {
  const data = withDates(await patch(realEstateSchema), "purchaseDate"), where = { id: params.id };
  return prisma.realEstate.update({ where, data: { ...data, ...correction(await prisma.realEstate.findUnique({ where }), data) } });
});
export const DELETE = route(async ({ params }) => { await prisma.realEstate.delete({ where: { id: params.id } }); });
