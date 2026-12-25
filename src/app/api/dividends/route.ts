import { addDays, addMonths, monthOf, monthRange, today, toDay } from "@/lib/dates";
import { round2, sum } from "@/lib/money";
import { route } from "@/lib/server/api";
import { getDividends, getRates } from "@/lib/server/market";
import { getInvestments } from "@/lib/server/wealth";

/** Calendrier : dividendes reçus sur 12 mois, et prévision en reprenant les versements de l'an dernier. */
export const GET = route(async () => {
  const inv = await getInvestments();
  const now = today(), month = monthOf(now);
  const lines = inv.portfolios.flatMap((p) => p.holdings).filter((h) => (h.assetType === "stock" || h.assetType === "etf") && h.source !== "manual");
  // Un titre présent dans deux portefeuilles verse un seul dividende, sur le total.
  const holdings = [...new Set(lines.map((h) => h.symbol))].map((symbol) => { const same = lines.filter((h) => h.symbol === symbol); return { symbol, name: same[0].name, quantity: same.reduce((q, h) => q + h.quantity, 0), value: sum(same.map((h) => h.value)) }; });
  const data = await Promise.all(holdings.map(async (h) => ({ h, d: await getDividends(h.symbol) })));
  const rates = await getRates(data.map((x) => x.d?.currency ?? "EUR"));
  const upcoming = data.flatMap(({ h, d }) => (d?.items ?? []).map((i) => ({ symbol: h.symbol, name: h.name, date: addDays(i.date, 364), perShare: i.amount, currency: d!.currency, amount: round2(i.amount * h.quantity * (rates[d!.currency] ?? 1)) })))
    .filter((x) => x.date >= now).sort((a, b) => a.date.localeCompare(b.date));
  const received = inv.portfolios.flatMap((p) => p.operations.filter((o) => o.type === "dividend" || o.type === "coupon").map((o) => ({ id: o.id, name: o.name, symbol: o.symbol, date: toDay(o.date), amount: round2(o.total - o.costs), portfolio: p.name })));
  // Un treizième mois quand un versement tombe juste avant le même jour de l'an prochain.
  const last = [addMonths(month, 11), ...upcoming.map((u) => monthOf(u.date))].sort().at(-1)!;
  const months = monthRange(month, last).map((m) => ({ month: m, amount: sum(upcoming.filter((u) => monthOf(u.date) === m).map((u) => u.amount)) }));
  const yearly = sum(upcoming.map((u) => u.amount));
  const base = sum(holdings.map((h) => h.value));
  return { months, upcoming, received, yearly, yieldRate: base > 0 ? yearly / base : 0, unknown: data.filter((x) => !x.d).map((x) => x.h.name), known: data.filter((x) => x.d).length };
});
