import { route } from "@/lib/server/api";
import { holdingSchema } from "@/lib/server/schemas";
import { prisma } from "@/lib/prisma";

export const PATCH = route(async ({ params, patch }) => {
  const data = await patch(holdingSchema.omit({ portfolioId: true }));
  const old = await prisma.holding.findUniqueOrThrow({ where: { id: params.id } });
  // Autre titre : le dernier cours connu ne le concerne plus.
  const changed = data.symbol !== undefined && data.symbol !== old.symbol;
  return prisma.$transaction(async (tx) => {
    const next = await tx.holding.update({ where: { id: params.id }, data: { ...data, ...(changed && { lastPrice: null, lastCurrency: null, lastPriceAt: null, sector: null }) } });
    // Ses opérations suivent : sous l'ancien symbole, l'historique compterait le titre deux fois.
    if (changed || next.name !== old.name) await tx.investmentTransaction.updateMany({ where: { portfolioId: old.portfolioId, symbol: old.symbol }, data: { symbol: next.symbol, name: next.name } });
    return next;
  });
});
export const DELETE = route(async ({ params }) => { await prisma.holding.delete({ where: { id: params.id } }); });
