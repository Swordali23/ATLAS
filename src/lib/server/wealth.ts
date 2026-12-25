import "server-only";
import { addDays, addMonths, addMonthsToDay, monthEnd, monthOf, monthRange, today, toDay, type Day, type Month } from "@/lib/dates";
import { ownedPart, valueOn } from "@/lib/assets";
import { loanStatus, releasedOn } from "@/lib/loans";
import { round2, sum } from "@/lib/money";
import { carryForward } from "@/lib/performance";
import { getHistory, getQuotes, getRates, refreshing, soon } from "@/lib/server/market";
import { prisma } from "@/lib/prisma";

const isMarket = (h: { manualPrice: number | null }) => h.manualPrice === null;

/** Portefeuilles valorisés en euros. Sans réseau, le dernier cours connu prend le relais. */
export async function getInvestments(until = soon()) {
  const portfolios = await prisma.portfolio.findMany({
    where: { isArchived: false }, orderBy: { createdAt: "asc" },
    include: { holdings: { include: { alerts: true }, orderBy: { name: "asc" } }, assuranceVie: true, transactions: { orderBy: [{ date: "desc" }, { createdAt: "desc" }] } },
  });
  const holdings = portfolios.flatMap((p) => p.holdings);
  const symbols = [...new Set(holdings.filter(isMarket).map((h) => h.symbol))];
  const quotes = await getQuotes(symbols, until);
  const rates = await getRates([...holdings.map((h) => h.currency), ...Object.values(quotes).map((q) => q.currency), ...holdings.map((h) => h.lastCurrency ?? "EUR"), ...portfolios.map((p) => p.currency), ...portfolios.flatMap((p) => p.transactions.map((t) => t.currency))], until);
  const missingRates = new Set<string>();
  const rate = (c: string) => { const r = rates[c.toUpperCase()]; if (r === undefined) { missingRates.add(c); return 1; } return r; };

  // Mémorise les cours pour les jours sans réseau.
  const fresh = holdings.filter((h) => isMarket(h) && quotes[h.symbol] && quotes[h.symbol].price !== h.lastPrice);
  if (fresh.length) await prisma.$transaction(fresh.map((h) => prisma.holding.update({ where: { id: h.id }, data: { lastPrice: quotes[h.symbol].price, lastCurrency: quotes[h.symbol].currency, lastPriceAt: new Date() } })));

  // Alertes franchies depuis le dernier passage.
  const hit = holdings.flatMap((h) => h.alerts.filter((a) => { const q = quotes[h.symbol]; return !a.triggered && q && (a.direction === "above" ? q.price >= a.targetPrice : q.price <= a.targetPrice); }));
  if (hit.length) await prisma.priceAlert.updateMany({ where: { id: { in: hit.map((a) => a.id) } }, data: { triggered: true, triggeredAt: new Date() } });
  const hitIds = new Set(hit.map((a) => a.id));

  const list = portfolios.map((p) => {
    const items = p.holdings.map((h) => {
      const q = isMarket(h) ? quotes[h.symbol] : undefined;
      const source = h.manualPrice !== null ? "manual" as const : q ? "live" as const : h.lastPrice !== null ? "last" as const : "cost" as const;
      const price = h.manualPrice ?? q?.price ?? h.lastPrice ?? h.averagePrice;
      const currency = source === "live" ? q!.currency : source === "last" ? h.lastCurrency ?? h.currency : h.currency;
      const value = round2(h.quantity * price * rate(currency));
      const cost = round2(h.quantity * h.averagePrice * rate(h.currency));
      return {
        id: h.id, portfolioId: p.id, symbol: h.symbol, name: h.name, quantity: h.quantity, averagePrice: h.averagePrice, currency: h.currency, assetType: h.assetType, manualPrice: h.manualPrice, feeRate: h.feeRate,
        price, priceCurrency: currency, source, lastPriceAt: h.lastPriceAt, changePercent: q?.changePercent ?? null, high52w: q?.high52w ?? null, low52w: q?.low52w ?? null,
        value, cost, gain: round2(value - cost), gainPercent: cost > 0 ? value / cost - 1 : 0,
        dayGain: q?.changePercent != null ? round2(value - value / (1 + q.changePercent)) : 0,
        alerts: h.alerts.map((a) => ({ id: a.id, targetPrice: a.targetPrice, direction: a.direction as "above" | "below", triggered: a.triggered || hitIds.has(a.id) })),
      };
    });
    const av = p.assuranceVie;
    const cash = round2(p.cash * rate(p.currency));
    const holdingsValue = sum(items.map((i) => i.value));
    const holdingsCost = sum(items.map((i) => i.cost));
    // Un contrat d'assurance vie vaut sa valeur de rachat ; à défaut, la somme de ses lignes, ou ce qui y a été versé.
    const declared = !av ? 0 : av.valeurRachat > 0 ? av.valeurRachat : items.length || p.cash || p.transactions.length ? 0 : av.versementsTotal;
    const useAv = declared > 0;
    const value = round2(useAv ? declared : holdingsValue + cash);
    const cost = round2(av && (useAv || av.versementsTotal > 0) ? av.versementsTotal : holdingsCost + cash);
    const operations = p.transactions.map((t) => ({ id: t.id, symbol: t.symbol, name: t.name, type: t.type as "buy" | "sell" | "dividend" | "coupon", quantity: t.quantity, price: t.price, fees: t.fees, currency: t.currency, realized: t.realized, gain: t.realized === null ? null : round2(t.realized * rate(t.currency)), date: toDay(t.date), notes: t.notes, total: round2(t.quantity * t.price * rate(t.currency)), costs: round2(t.fees * rate(t.currency)) }));
    return {
      id: p.id, name: p.name, type: p.type, description: p.description, currency: p.currency, color: p.color, cash: p.cash, feeRate: p.feeRate, openedAt: p.openedAt ? toDay(p.openedAt) : null,
      assuranceVie: av ? { assureur: av.assureur, dateOuverture: toDay(av.dateOuverture), versementsTotal: av.versementsTotal, valeurRachat: av.valeurRachat, tauxRendement: av.tauxRendement, typeFond: av.typeFond, fraisGestion: av.fraisGestion } : null,
      /** Contrat suivi par sa valeur globale, sans compter ses lignes ni ses espèces. */
      whole: useAv, holdings: items, operations, value, cost, gain: round2(value - cost), gainPercent: cost > 0 ? value / cost - 1 : 0,
      dayGain: useAv ? 0 : sum(items.map((i) => i.dayGain)),
      realized: sum(operations.filter((o) => o.realized !== null).map((o) => o.realized! * rate(o.currency))),
      dividends: sum(operations.filter((o) => o.type === "dividend" || o.type === "coupon").map((o) => o.total - o.costs)),
    };
  });
  const value = sum(list.map((p) => p.value)), cost = sum(list.map((p) => p.cost)), dayGain = sum(list.map((p) => p.dayGain));
  return {
    portfolios: list, value, cost, gain: round2(value - cost), gainPercent: cost > 0 ? value / cost - 1 : 0, dayGain, dayPercent: value - dayGain > 0 ? dayGain / (value - dayGain) : 0,
    realized: sum(list.map((p) => p.realized)), dividends: sum(list.map((p) => p.dividends)),
    offline: symbols.length > 0 && !symbols.some((s) => quotes[s]), missing: symbols.filter((s) => !quotes[s]), missingRates: [...missingRates], refreshing: refreshing(), updatedAt: new Date().toISOString(),
  };
}
export type InvestmentsDto = Awaited<ReturnType<typeof getInvestments>>;
export type PortfolioDto = InvestmentsDto["portfolios"][number];
export type HoldingDto = PortfolioDto["holdings"][number];
export type OperationDto = PortfolioDto["operations"][number];

export async function listAccounts() {
  const [accounts, last, incoming] = await Promise.all([
    prisma.account.findMany({ where: { isArchived: false }, include: { _count: { select: { transactions: true, recurringTransactions: true } }, savingsGoals: { select: { name: true } } }, orderBy: { createdAt: "asc" } }),
    prisma.transaction.groupBy({ by: ["accountId"], _max: { date: true } }), prisma.transaction.groupBy({ by: ["toAccountId"], where: { toAccountId: { not: null } }, _count: true }),
  ]);
  const lastDate = new Map(last.map((l) => [l.accountId, l._max.date]));
  return accounts.map((a) => ({ id: a.id, name: a.name, type: a.type as "checking" | "savings" | "credit" | "cash", balance: a.balance, currency: a.currency, color: a.color, icon: a.icon, institution: a.institution, interestRate: a.interestRate, count: a._count.transactions, recurring: a._count.recurringTransactions, goals: a.savingsGoals.map((g) => g.name), received: incoming.find((i) => i.toAccountId === a.id)?._count ?? 0, lastDate: lastDate.get(a.id) ? toDay(lastDate.get(a.id)!) : null }));
}
export type AccountDto = Awaited<ReturnType<typeof listAccounts>>[number];

export async function listLoans() {
  const now = today();
  return (await prisma.loan.findMany({ orderBy: { createdAt: "asc" }, include: { realEstates: { select: { id: true, name: true, purchaseDate: true } } } }))
    .map((l) => { const base = { ...l, startDate: toDay(l.startDate) }; return { ...base, realEstates: l.realEstates.map((e) => ({ id: e.id, name: e.name })), releasedOn: releasedOn(base.startDate, l.realEstates.map((e) => toDay(e.purchaseDate))), ...loanStatus(base, now) }; });
}
export type LoanDto = Awaited<ReturnType<typeof listLoans>>[number];

export async function listRealEstate() {
  const loans = new Map((await listLoans()).map((l) => [l.id, l]));
  return (await prisma.realEstate.findMany({ orderBy: { createdAt: "asc" } })).map((r) => {
    const loan = r.loanId ? loans.get(r.loanId) ?? null : null;
    const owned = ownedPart(r.currentValue, r.share), paid = ownedPart(r.purchasePrice, r.share);
    const rent = (r.monthlyRent ?? 0) * 12, charges = (r.monthlyCharges ?? 0) * 12;
    // Un crédit remboursé, ou dont la première échéance est à plus d'un mois, ne coûte rien aujourd'hui.
    const paying = loan && !loan.finished && addMonthsToDay(loan.startDate, -1) <= today();
    return {
      ...r, purchaseDate: toDay(r.purchaseDate), owned, gain: round2(owned - paid), gainPercent: r.purchasePrice > 0 ? r.currentValue / r.purchasePrice - 1 : 0,
      loan: loan ? { id: loan.id, name: loan.name, remaining: loan.remaining, payment: loan.payment } : null, equity: round2(owned - (loan?.remaining ?? 0)),
      grossYield: rent > 0 && r.purchasePrice > 0 ? rent / r.purchasePrice : null, netYield: rent > 0 && r.purchasePrice > 0 ? (rent - charges) / r.purchasePrice : null,
      cashflow: rent > 0 ? round2(ownedPart((r.monthlyRent ?? 0) - (r.monthlyCharges ?? 0), r.share) - (paying ? loan.payment : 0)) : null,
    };
  });
}
export type RealEstateDto = Awaited<ReturnType<typeof listRealEstate>>[number];

/** Corriger la part ou la date d'achat d'un bien change aussi son passé : on note quand. */
export function correction(old: { share: number; purchaseDate: Date } | null, next: { share?: number; purchaseDate?: Date }) {
  const changed = old && ((next.share ?? old.share) !== old.share || (next.purchaseDate ?? old.purchaseDate).getTime() !== old.purchaseDate.getTime());
  return changed ? { correctedAt: new Date() } : {};
}

export async function listAssets() {
  const now = today();
  return (await prisma.asset.findMany({ orderBy: { createdAt: "asc" } })).map((a) => {
    const base = { ...a, purchaseDate: toDay(a.purchaseDate), valuedAt: toDay(a.valuedAt) };
    // Un bien pas encore acheté montre son prix, sans compter dans le patrimoine.
    const value = valueOn(base, now), owned = ownedPart(value, a.share), paid = ownedPart(a.purchasePrice, a.share), coming = base.purchaseDate > now;
    return { ...base, value: coming ? a.currentValue : value, owned, coming, gain: coming ? 0 : round2(owned - paid), gainPercent: !coming && paid > 0 ? owned / paid - 1 : 0 };
  });
}
export type AssetDto = Awaited<ReturnType<typeof listAssets>>[number];

const CLASS_OF: Record<string, string> = { stock: "Actions et fonds", etf: "Actions et fonds", crypto: "Crypto", bond: "Obligations", other: "Autres placements" };

export async function getNetWorth() {
  const now = today(), until = soon();
  // Cours passés demandés tout de suite, en même temps que ceux du jour.
  void prisma.holding.findMany({ where: { manualPrice: null }, distinct: ["symbol"], select: { symbol: true } }).then((list) => list.forEach((h) => void getHistory(h.symbol, "10y", until)), () => {});
  const [investments, accounts, loans, estates, assets] = await Promise.all([getInvestments(until), listAccounts(), listLoans(), listRealEstate(), listAssets()]);
  const rates = await getRates(accounts.map((a) => a.currency), until);
  const missingRates = [...new Set([...investments.missingRates, ...accounts.filter((a) => a.balance && rates[a.currency] === undefined).map((a) => a.currency)])];
  const cash = sum(accounts.map((a) => a.balance * (rates[a.currency] ?? 1)));
  // Un achat ou un crédit à venir ne compte pas encore.
  const realEstate = sum(estates.filter((e) => e.purchaseDate <= now).map((e) => e.owned));
  const others = sum(assets.map((a) => a.owned));
  const debts = sum(loans.filter((l) => l.releasedOn <= now).map((l) => l.remaining));

  const classes: Record<string, number> = {};
  const add = (k: string, v: number) => { if (v) classes[k] = round2((classes[k] ?? 0) + v); };
  add("Liquidités", cash);
  for (const p of investments.portfolios) {
    if (p.type === "ASSURANCE_VIE" && p.whole) { add("Assurance vie", p.value); continue; }
    for (const h of p.holdings) add(CLASS_OF[h.assetType] ?? "Autres placements", h.value);
    add("Liquidités", round2(p.value - sum(p.holdings.map((h) => h.value))));
  }
  add("Immobilier", realEstate);
  add("Autres biens", others);

  const current = { cash, investments: investments.value, realEstate, others, debts };
  const empty = !accounts.length && !investments.portfolios.length && !loans.length && !estates.length && !assets.length;
  if (!empty && !investments.offline && !investments.refreshing && !missingRates.length) await prisma.snapshot.upsert({ where: { day: now }, update: current, create: { day: now, ...current } });
  const net = round2(cash + investments.value + realEstate + others - debts);
  const history = empty ? [] : await getHistoryPoints(now, investments, accounts, loans, assets, rates, current, until);
  return { ...current, net, gross: round2(net + debts), classes, history, empty, offline: investments.offline, missingRates, refreshing: refreshing() };
}
export type NetWorthDto = Awaited<ReturnType<typeof getNetWorth>>;

export interface HistoryPoint { month: Month; cash: number; investments: number; realEstate: number; others: number; debts: number; net: number; estimated: boolean }

/**
 * Patrimoine à chaque fin de mois. Un relevé pris ce mois-là par Atlas fait foi ; sinon on
 * remonte le temps depuis aujourd'hui (opérations, cours passés, tableaux d'amortissement).
 */
async function getHistoryPoints(now: Day, inv: InvestmentsDto, accounts: AccountDto[], loans: LoanDto[], assets: AssetDto[], rates: Record<string, number>, current: { cash: number; investments: number; realEstate: number; others: number; debts: number }, until: number): Promise<HistoryPoint[]> {
  const [txs, estates, snapshots, operations, added] = await Promise.all([
    prisma.transaction.findMany({ select: { type: true, amount: true, date: true, accountId: true, toAccountId: true, createdAt: true }, orderBy: { date: "asc" } }).then((list) => list.map((t) => ({ ...t, date: toDay(t.date) }))),
    prisma.realEstate.findMany(), prisma.snapshot.findMany({ orderBy: { day: "asc" } }),
    prisma.investmentTransaction.findMany({ where: { portfolioId: { in: inv.portfolios.map((p) => p.id) } }, orderBy: [{ date: "asc" }, { createdAt: "asc" }] }).then((list) => list.map((o) => ({ ...o, date: toDay(o.date) }))),
    prisma.account.findMany({ select: { createdAt: true } }),
  ]);
  const starts = [txs[0]?.date, ...operations.map((o) => o.date), ...estates.map((e) => toDay(e.purchaseDate)), ...assets.map((a) => a.purchaseDate), ...loans.map((l) => l.releasedOn), snapshots[0]?.day].filter((d): d is Day => !!d && d <= now);
  const thisMonth = monthOf(now);
  const earliest = starts.length ? starts.sort()[0] : now;
  const limit = addMonths(thisMonth, -119);
  const months = monthRange(monthOf(earliest) > limit ? monthOf(earliest) : limit, thisMonth);

  const active = new Map(accounts.map((a) => [a.id, rates[a.currency] ?? 1]));
  const holdings = inv.portfolios.flatMap((p) => (p.whole ? [] : p.holdings));
  // Titres entièrement vendus : ils comptaient encore dans le passé.
  const held = new Set(inv.portfolios.flatMap((p) => p.holdings.map((h) => `${p.id}|${h.symbol}`)));
  const insured = new Set(inv.portfolios.filter((p) => p.whole).map((p) => p.id));
  const sold = new Map<string, typeof operations>();
  for (const o of operations) { const k = `${o.portfolioId}|${o.symbol}`; if (!held.has(k) && !insured.has(o.portfolioId) && (o.type === "buy" || o.type === "sell")) sold.set(k, [...(sold.get(k) ?? []), o]); }
  const opRates = sold.size ? await getRates([...sold.values()].flat().map((o) => o.currency), until) : {};
  const past = new Map<string, Record<Month, number>>();
  if (months.length > 1) await Promise.all([...new Set([...holdings.filter((h) => h.source !== "manual").map((h) => h.symbol), ...[...sold.values()].filter((l) => l.every((o) => o.manualPrice === null)).map((l) => l[0].symbol)])].map(async (s) => {
    const byMonth: Record<Month, number> = {};
    for (const p of await getHistory(s, "10y", until)) byMonth[monthOf(p.date)] = p.close;
    past.set(s, carryForward(byMonth, months));
  }));
  // Une photo fait foi si elle date de la fin du mois et si rien d'antérieur n'a été ajouté depuis.
  const entries = [...txs.map((t) => ({ on: t.date, at: t.createdAt })), ...operations.map((o) => ({ on: o.date, at: o.createdAt })), ...estates.map((e) => ({ on: toDay(e.purchaseDate), at: e.createdAt })), ...assets.map((a) => ({ on: a.purchaseDate, at: a.createdAt })), ...loans.map((l) => ({ on: l.releasedOn, at: l.createdAt })), ...added.map((a) => ({ on: "", at: a.createdAt }))];
  const snapByMonth = new Map(snapshots.filter((s) => s.day >= addDays(monthEnd(monthOf(s.day)), -4) && !entries.some((e) => e.on <= s.day && toDay(e.at) > s.day)).map((s) => [monthOf(s.day), s]));

  // Valeur d'un bien : progression régulière entre le prix d'achat et la valeur actuelle.
  const estatesOn = (day: Day) => sum(estates.map((e) => {
    const start = e.purchaseDate.getTime(), t = new Date(`${day}T00:00:00Z`).getTime(), n = new Date(`${now}T00:00:00Z`).getTime();
    return t < start ? 0 : ownedPart(n <= start ? e.currentValue : e.purchasePrice + ((e.currentValue - e.purchasePrice) * (t - start)) / (n - start), e.share);
  }));
  const assetsOn = (day: Day) => sum(assets.map((a) => ownedPart(valueOn(a, day), a.share)));

  return months.map((month) => {
    if (month === thisMonth) return { month, ...current, net: round2(current.cash + current.investments + current.realEstate + current.others - current.debts), estimated: false };
    const snap = snapByMonth.get(month), end = monthEnd(month);
    // Un bien corrigé depuis la photo se recalcule ; le reste de la photo tient toujours.
    if (snap) {
      const stale = (list: { correctedAt: Date | null }[]) => list.some((x) => x.correctedAt && toDay(x.correctedAt) > snap.day);
      const p = { cash: snap.cash, investments: snap.investments, realEstate: stale(estates) ? estatesOn(end) : snap.realEstate, others: stale(assets) ? assetsOn(end) : snap.others, debts: snap.debts };
      return { month, ...p, net: round2(p.cash + p.investments + p.realEstate + p.others - p.debts), estimated: false };
    }
    let cash = current.cash;
    for (const t of txs) {
      if (t.date <= end) continue;
      const from = active.get(t.accountId), to = t.toAccountId ? active.get(t.toAccountId) : undefined;
      if (t.type === "income" && from) cash -= t.amount * from;
      if (t.type === "expense" && from) cash += t.amount * from;
      if (t.type === "transfer" && t.toAccountId) { if (from) cash += t.amount * from; if (to) cash -= t.amount * to; }
    }
    let investments = 0;
    for (const p of inv.portfolios) {
      if (p.whole) { if ((p.assuranceVie?.dateOuverture ?? "") <= end) investments += p.value; continue; }
      const spare = p.value - sum(p.holdings.map((h) => h.value));
      const moved = sum(operations.filter((o) => o.portfolioId === p.id && o.date > end && o.cashDelta).map((o) => o.cashDelta!));
      investments += Math.max(0, spare - moved * (p.cash > 0 ? spare / p.cash : 1));
    }
    for (const h of holdings) {
      let quantity = h.quantity;
      for (const o of operations) if (o.portfolioId === h.portfolioId && o.symbol === h.symbol && o.date > end) quantity += o.type === "buy" ? -o.quantity : o.type === "sell" ? o.quantity : 0;
      const then = past.get(h.symbol)?.[month];
      const unit = h.quantity > 0 ? h.value / h.quantity : 0;
      investments += Math.max(0, quantity) * (then && h.price > 0 ? (then / h.price) * unit : unit);
    }
    for (const list of sold.values()) {
      const before = list.filter((o) => o.date <= end);
      const quantity = before.reduce((q, o) => q + (o.type === "buy" ? o.quantity : -o.quantity), 0);
      if (quantity > 1e-9) investments += quantity * (past.get(list[0].symbol)?.[month] ?? before[before.length - 1].price) * (opRates[list[0].currency] ?? 1);
    }
    const realEstate = estatesOn(end);
    const debts = sum(loans.map((l) => (l.releasedOn > end ? 0 : loanStatus(l, end).remaining)));
    const others = assetsOn(end);
    const point = { cash: round2(cash), investments: round2(investments), realEstate, others, debts };
    return { month, ...point, net: round2(point.cash + point.investments + point.realEstate + point.others - point.debts), estimated: true };
  });
}
