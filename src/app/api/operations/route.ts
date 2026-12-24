import { z } from "zod";
import { toDate, toDay } from "@/lib/dates";
import { applyOperation } from "@/lib/holdings";
import { round2 } from "@/lib/money";
import { ApiError, f, notFound, route } from "@/lib/server/api";
import { getRates } from "@/lib/server/market";
import { ASSET_TYPES } from "@/lib/server/schemas";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  portfolioId: f.id, type: z.enum(["buy", "sell", "dividend"]), symbol: f.text.max(30).transform((s) => s.toUpperCase()), name: f.text.max(120), assetType: z.enum(ASSET_TYPES).default("stock"),
  currency: f.currency.default("EUR"), quantity: f.positive, price: f.positive, fees: f.zeroPlus.default(0), date: f.day, notes: f.longText.nullish(), useCash: z.boolean().default(false),
  // Titre non coté : son prix d'achat devient son prix, sans chercher de cours.
  unlisted: z.boolean().default(false),
});

/** Achat, vente ou dividende. Un achat ou une vente met à jour la position et son prix de revient. */
export const POST = route(async ({ body }) => {
  const { useCash, assetType, unlisted, ...op } = await body(schema);
  // Titre et espèces dans deux devises : conversion au taux du jour.
  const cashCurrency = useCash ? (await prisma.portfolio.findUnique({ where: { id: op.portfolioId }, select: { currency: true } }))?.currency ?? op.currency : op.currency;
  const rates = cashCurrency === op.currency ? {} : await getRates([op.currency, cashCurrency]);
  const change = cashCurrency === op.currency ? 1 : rates[op.currency] / rates[cashCurrency];
  if (!(change > 0)) throw new ApiError(`Le taux de change entre ${op.currency} et ${cashCurrency} n’est pas connu. Réessayez avec Internet, ou enregistrez sans les espèces du portefeuille.`);
  return prisma.$transaction(async (tx) => {
    const portfolio = await tx.portfolio.findUnique({ where: { id: op.portfolioId } });
    if (!portfolio) throw notFound("Portefeuille");
    const holding = await tx.holding.findUnique({ where: { portfolioId_symbol: { portfolioId: op.portfolioId, symbol: op.symbol } } });
    let realized: number | null = null;
    if (op.type !== "dividend") {
      if (holding && holding.currency !== op.currency) throw new ApiError(`Cette position est suivie en ${holding.currency} : saisissez le prix dans cette devise.`);
      let result;
      try { result = applyOperation(holding, { type: op.type, quantity: op.quantity, price: op.price, fees: op.fees }); }
      catch { throw new ApiError(holding ? `Vous ne détenez que ${holding.quantity.toLocaleString("fr-FR", { maximumFractionDigits: 8 })} titres.` : "Vous ne détenez pas ce titre dans ce portefeuille."); }
      realized = result.realized;
      if (!result.position) await tx.holding.delete({ where: { id: holding!.id } });
      else if (holding) {
        // Titre non coté : son prix suit la dernière opération, sauf s'il a été changé à la main depuis.
        const last = holding.manualPrice === null ? null : await tx.investmentTransaction.findFirst({ where: { portfolioId: op.portfolioId, symbol: op.symbol, type: { in: ["buy", "sell"] } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] });
        const follows = !!last && last.price === holding.manualPrice && toDay(last.date) <= op.date;
        await tx.holding.update({ where: { id: holding.id }, data: { ...result.position, ...(follows && { manualPrice: op.price }) } });
      }
      else await tx.holding.create({ data: { portfolioId: op.portfolioId, symbol: op.symbol, name: op.name, currency: op.currency, assetType, ...(unlisted && { manualPrice: op.price }), ...result.position } });
    }
    let cashDelta: number | null = null;
    if (useCash) {
      const total = op.quantity * op.price;
      cashDelta = round2((op.type === "buy" ? -total - op.fees : total - op.fees) * change);
      const cash = round2(portfolio.cash + cashDelta);
      if (cash < 0) throw new ApiError("Pas assez d’espèces dans ce portefeuille pour cet achat.");
      await tx.portfolio.update({ where: { id: portfolio.id }, data: { cash } });
    }
    return tx.investmentTransaction.create({ data: { ...op, date: toDate(op.date), realized, cashDelta, assetType: holding?.assetType ?? assetType, manualPrice: holding ? holding.manualPrice : unlisted ? op.price : null } });
  });
});
