import { revertOperation } from "@/lib/holdings";
import { ApiError, notFound, route } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

/** Supprime une opération et annule son effet sur la position. */
export const DELETE = route(async ({ params, query }) => prisma.$transaction(async (tx) => {
  const op = await tx.investmentTransaction.findUnique({ where: { id: params.id } });
  if (!op) throw notFound("Opération");
  if ((op.type === "buy" || op.type === "sell") && query.get("keepPosition") !== "1") {
    const holding = await tx.holding.findUnique({ where: { portfolioId_symbol: { portfolioId: op.portfolioId, symbol: op.symbol } } });
    let position;
    try { position = revertOperation(holding, { type: op.type, quantity: op.quantity, price: op.price, fees: op.fees, realized: op.realized }); }
    catch { throw new ApiError("Une partie des titres de cet achat a déjà été vendue : supprimez d’abord la vente."); }
    if (!position) await tx.holding.delete({ where: { id: holding!.id } });
    else if (holding) await tx.holding.update({ where: { id: holding.id }, data: position });
    else await tx.holding.create({ data: { portfolioId: op.portfolioId, symbol: op.symbol, name: op.name, currency: op.currency, assetType: /-(EUR|USD)$/.test(op.symbol) ? "crypto" : "stock", ...position } });
  }
  await tx.investmentTransaction.delete({ where: { id: op.id } });
}));
