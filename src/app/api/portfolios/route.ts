import { route, withDates } from "@/lib/server/api";
import { portfolioSchema } from "@/lib/server/schemas";
import { prisma } from "@/lib/prisma";

export const POST = route(async ({ body }) => {
  const { assuranceVie, ...data } = await body(portfolioSchema);
  return prisma.portfolio.create({ data: { ...withDates(data, "openedAt"), ...(assuranceVie && { assuranceVie: { create: withDates(assuranceVie, "dateOuverture") } }) } });
});
