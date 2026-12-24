import { removeOperation, type Operation } from "@/lib/holdings";
import { formatMoney, round2 } from "@/lib/money";
import { ApiError, notFound, route } from "@/lib/server/api";
import { prisma } from "@/lib/prisma";

/** Supprime une opération et annule son effet sur la position et les espèces. */
export const DELETE = route(async ({ params, query }) => prisma.$transaction(async (tx) => {
  const op = await tx.investmentTransaction.findUnique({ where: { id: params.id } });
  if (!op) throw notFound("Opération");
  const undo = query.get("keepPosition") !== "1";
  if (undo && (op.type === "buy" || op.type === "sell")) {
    const holding = await tx.holding.findUnique({ where: { portfolioId_symbol: { portfolioId: op.portfolioId, symbol: op.symbol } } });
    const history = await tx.investmentTransaction.findMany({ where: { portfolioId: op.portfolioId, symbol: op.symbol, type: { in: ["buy", "sell"] } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    let next;
    try { next = removeOperation(holding, history.map((o) => ({ ...o, type: o.type as Operation["type"] })), op.id); }
    catch { throw new ApiError("Une partie des titres de cet achat a déjà été vendue : supprimez d’abord la vente."); }
    if (!next.position) { if (holding) await tx.holding.delete({ where: { id: holding.id } }); }
    else if (holding) {
      // Titre non coté : il reprend le prix d'avant, si c'est bien cette opération qui l'avait fixé.
      const last = [...history].sort((a, b) => a.date.getTime() - b.date.getTime()).at(-1);
      const priced = holding.manualPrice !== null && last?.id === op.id && op.price === holding.manualPrice && op.manualPrice !== null;
      await tx.holding.update({ where: { id: holding.id }, data: { ...next.position, ...(priced && { manualPrice: op.manualPrice }) } });
    }
    else {
      const assetType = op.assetType ?? (/-(EUR|USD)$/.test(op.symbol) ? "crypto" : "stock");
      await tx.holding.create({ data: { portfolioId: op.portfolioId, symbol: op.symbol, name: op.name, currency: op.currency, assetType, manualPrice: op.manualPrice, ...next.position } });
    }
    for (const [id, realized] of next.realized) await tx.investmentTransaction.update({ where: { id }, data: { realized } });
  }
  if (undo && op.cashDelta) {
    const portfolio = await tx.portfolio.findUniqueOrThrow({ where: { id: op.portfolioId } });
    const cash = round2(portfolio.cash - op.cashDelta);
    if (cash < 0) throw new ApiError(`L’argent de cette opération a déjà servi : ${formatMoney(op.cashDelta, portfolio.currency)} versés, ${formatMoney(portfolio.cash, portfolio.currency)} restants. Supprimez d’abord l’achat qu’il a payé, ou corrigez les espèces du portefeuille.`);
    await tx.portfolio.update({ where: { id: portfolio.id }, data: { cash } });
  }
  await tx.investmentTransaction.delete({ where: { id: op.id } });
}));
