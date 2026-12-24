import { route, withDates } from "@/lib/server/api";
import { portfolioSchema } from "@/lib/server/schemas";
import { prisma } from "@/lib/prisma";

export const PATCH = route(async ({ params, body }) => {
  const { assuranceVie, ...data } = await body(portfolioSchema.partial());
  const av = assuranceVie ? withDates(assuranceVie, "dateOuverture") : null;
  return prisma.portfolio.update({ where: { id: params.id }, data: { ...withDates(data, "openedAt"), ...(av && { assuranceVie: { upsert: { create: av, update: av } } }) } });
});
export const DELETE = route(async ({ params }) => { await prisma.portfolio.delete({ where: { id: params.id } }); });
