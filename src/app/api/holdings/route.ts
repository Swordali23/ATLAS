import { ApiError, route } from "@/lib/server/api";
import { holdingSchema } from "@/lib/server/schemas";
import { prisma } from "@/lib/prisma";

export const POST = route(async ({ body }) => {
  const data = await body(holdingSchema);
  if (await prisma.holding.findUnique({ where: { portfolioId_symbol: { portfolioId: data.portfolioId, symbol: data.symbol } } })) {
    throw new ApiError(`${data.name} est déjà dans ce portefeuille. Ouvrez la ligne pour la modifier, ou ajoutez un achat.`, 409);
  }
  return prisma.holding.create({ data });
});
