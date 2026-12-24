import { addDays, addMonths, monthOf, monthRange, today, toDay } from "@/lib/dates";
import { round2, sum } from "@/lib/money";
import { route } from "@/lib/server/api";
import { getDividends, getRates } from "@/lib/server/market";
import { getInvestments } from "@/lib/server/wealth";

/** Calendrier : dividendes reçus sur 12 mois, et prévision en reprenant les versements de l'an dernier. */
export const GET = route(async () => {
  const inv = await getInvestments();
  const now = today(), month = monthOf(now);
  const holdings = inv.portfolios.flatMap((p) => p.holdings).filter((h) => (h.assetType === "stock" || h.assetType === "etf") && h.source !== "manual");
  const data = await Promise.all(holdings.map(async (h) => ({ h, d: await getDividends(h.symbol) })));
  const rates = await getRates(data.map((x) => x.d?.currency ?? "EUR"));
  const upcoming = data.flatMap(({ h, d }) => (d?.items ?? []).map((i) => ({ symbol: h.symbol, name: h.name, date: addDays(i.date, 364), perShare: i.amount, currency: d!.currency, amount: round2(i.amount * h.quantity * (rates[d!.currency] ?? 1)) })))
    .filter((x) => x.date >= now).sort((a, b) => a.date.localeCompare(b.date));
  const received = inv.portfolios.flatMap((p) => p.operations.filter((o) => o.type === "dividend" || o.type === "coupon").map((o) => ({ id: o.id, name: o.name, symbol: o.symbol, date: toDay(o.date), amount: o.total, portfolio: p.name })));
  const months = monthRange(month, addMonths(month, 11)).map((m) => ({ month: m, amount: sum(upcoming.filter((u) => monthOf(u.date) === m).map((u) => u.amount)) }));
  const yearly = sum(upcoming.map((u) => u.amount));
  const base = sum(holdings.map((h) => h.value));
  return { months, upcoming, received, yearly, yieldRate: base > 0 ? yearly / base : 0, unknown: data.filter((x) => !x.d).map((x) => x.h.name) };
});
