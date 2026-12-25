import { advice, diversification, regionOf } from "@/lib/analysis";
import { round2, sum } from "@/lib/money";
import { sectorShares } from "@/lib/sectors";
import { route } from "@/lib/server/api";
import { getSector, refreshing, soon } from "@/lib/server/market";
import { averageMonthly } from "@/lib/server/queries";
import { getInvestments, getNetWorth } from "@/lib/server/wealth";
import { prisma } from "@/lib/prisma";

export const GET = route(async () => {
  const [net, inv, average, budgets, target] = await Promise.all([getNetWorth(), getInvestments(), averageMonthly(), prisma.budget.count({ where: { amount: { gt: 0 } } }), prisma.setting.findUnique({ where: { key: "allocation:target" } })]);
  // Un même titre détenu dans deux portefeuilles compte pour une seule ligne.
  const merged = new Map<string, { symbol: string; name: string; assetType: string; value: number; cost: number; portfolioType: string }>();
  for (const p of inv.portfolios) for (const h of p.holdings) {
    const m = merged.get(h.symbol);
    if (m) { m.value += h.value; m.cost += h.cost; } else merged.set(h.symbol, { symbol: h.symbol, name: h.name, assetType: h.assetType, value: h.value, cost: h.cost, portfolioType: p.type });
  }
  const positions = [...merged.values()];
  const total = sum(positions.map((p) => p.value));
  const regions = new Map<string, number>();
  for (const p of positions) { const r = regionOf(p); regions.set(r, (regions.get(r) ?? 0) + p.value); }
  // Le secteur d'une société ne change pas : une fois trouvé, il est gardé.
  const until = soon(), sectors: Record<string, string> = {};
  const saved = await prisma.holding.findMany({ where: { assetType: "stock" }, select: { symbol: true, sector: true, manualPrice: true } });
  for (const h of saved) if (h.sector) sectors[h.symbol] = h.sector;
  const wanted = [...new Set(saved.filter((h) => !sectors[h.symbol] && h.manualPrice === null).map((h) => h.symbol))];
  await Promise.all(wanted.map(async (symbol) => { const sector = await getSector(symbol, until); if (sector) { sectors[symbol] = sector; await prisma.holding.updateMany({ where: { symbol }, data: { sector } }); } }));
  return {
    sectors: sectorShares(positions, sectors),
    refreshing: refreshing(),
    classes: net.classes, net: net.net, target: target ? (JSON.parse(target.value) as Record<string, number>) : null,
    regions: [...regions].map(([name, value]) => ({ name, value: round2(value), share: total > 0 ? value / total : 0 })).sort((a, b) => b.value - a.value),
    ...diversification(positions, net.classes),
    performance: positions.map((p) => ({ symbol: p.symbol, name: p.name, gain: round2(p.value - p.cost), percent: p.cost > 0 ? p.value / p.cost - 1 : 0 })).sort((a, b) => b.percent - a.percent),
    advice: advice({ classes: net.classes, positions, portfolioTypes: inv.portfolios.map((p) => p.type), cash: net.classes["Liquidités"] ?? 0, monthlyExpense: average.expense, hasBudget: budgets > 0, debts: net.debts }),
    average, count: positions.length,
  };
});
