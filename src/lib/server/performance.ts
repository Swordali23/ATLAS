import "server-only";
import { addMonths, monthOf, monthRange, today, toDay, type Month } from "@/lib/dates";
import { carryForward, INDEXES, performanceIndex, type IndexKey, type PerformancePoint } from "@/lib/performance";
import { getHistory, refreshing, soon } from "@/lib/server/market";
import { getInvestments } from "@/lib/server/wealth";
import { prisma } from "@/lib/prisma";

/** Performance des titres cotés face aux indices, mois par mois. */
export async function getPerformance() {
  const until = soon(), now = monthOf(today()), inv = await getInvestments(until);
  const portfolios = inv.portfolios.filter((p) => !p.whole);
  const operations = (await prisma.investmentTransaction.findMany({ where: { portfolioId: { in: portfolios.map((p) => p.id) } } })).map((o) => ({ ...o, month: monthOf(toDay(o.date)) }));
  const lines = new Map<string, { symbol: string; currency: string; quantity: number; ops: typeof operations }>();
  for (const p of portfolios) for (const h of p.holdings) if (h.source !== "manual") lines.set(`${p.id}|${h.symbol}`, { symbol: h.symbol, currency: h.priceCurrency, quantity: h.quantity, ops: [] });
  const manual = new Set(portfolios.flatMap((p) => p.holdings.filter((h) => h.source === "manual").map((h) => `${p.id}|${h.symbol}`)));
  for (const o of operations) {
    const key = `${o.portfolioId}|${o.symbol}`;
    if (manual.has(key) || o.manualPrice !== null) continue;
    if (!lines.has(key)) lines.set(key, { symbol: o.symbol, currency: o.currency, quantity: 0, ops: [] });
    lines.get(key)!.ops.push(o);
  }
  const list = [...lines.values()], delta = (l: (typeof list)[number], after: Month) => l.ops.reduce((q, o) => q + (o.month <= after ? 0 : o.type === "buy" ? o.quantity : o.type === "sell" ? -o.quantity : 0), 0);
  // Quantité que les opérations n'expliquent pas : achetée avant, à une date inconnue.
  const undated = list.filter((l) => l.quantity - delta(l, "0000-00") > 1e-6).length;
  const first = operations.map((o) => o.month).sort()[0];
  const earliest = [first, undated ? addMonths(now, -36) : undefined].filter((m): m is Month => !!m).sort()[0] ?? now;
  const limit = addMonths(now, -120), months = monthRange(earliest > limit ? earliest : limit, now);

  const byMonth = async (symbol: string) => carryForward(Object.fromEntries((await getHistory(symbol, "10y", until)).map((p) => [monthOf(p.date), p.close])), months);
  const currencies = [...new Set(list.map((l) => l.currency))].filter((c) => c !== "EUR"), symbols = [...new Set(list.map((l) => l.symbol))], keys = Object.keys(INDEXES) as IndexKey[];
  const [prices, rates, indexes] = await Promise.all([Promise.all(symbols.map(byMonth)), Promise.all(currencies.map((c) => byMonth(`${c}EUR=X`))), Promise.all(keys.map((k) => byMonth(INDEXES[k].symbol)))]);
  const own = performanceIndex(months.length, list.map((l) => {
    const price = prices[symbols.indexOf(l.symbol)], fx = l.currency === "EUR" ? null : rates[currencies.indexOf(l.currency)];
    return {
      quantity: months.map((m) => Math.max(0, l.quantity - delta(l, m))),
      price: months.map((m) => (fx ? price[m] && fx[m] ? price[m] * fx[m] : undefined : price[m])),
      income: months.map((m) => l.ops.reduce((s, o) => s + (o.month === m && (o.type === "dividend" || o.type === "coupon") ? (o.quantity * o.price - o.fees) * (o.currency === "EUR" ? 1 : fx?.[m] ?? 0) : 0), 0)),
    };
  }));
  const points: PerformancePoint[] = months.map((month, i) => ({ month, own: own[i], ...Object.fromEntries(keys.map((k, j) => [k, indexes[j][month] ?? null])) }));
  return { points, undated, refreshing: refreshing() };
}
export type PerformanceDto = Awaited<ReturnType<typeof getPerformance>>;
