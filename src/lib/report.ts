import { addDays, addMonths, addMonthsToDay, daysBetween, monthEnd, monthOf, monthRange, monthStart, type Day, type Month } from "@/lib/dates";
import { cleanLabel, merchantKey, withoutMonth } from "@/lib/import/labels";
import { round2, sum } from "@/lib/money";

export interface ReportTx { id: string; date: Day; type: string; amount: number; category: string; description: string; accountId?: string; splitId?: string | null }

/** Un remboursement est une rentrée d'argent pour le compte, mais une dépense en moins pour le bilan et le budget. */
export const asSpending = <T extends { type: string; amount: number; refund?: boolean }>(t: T): T => (t.refund && t.type === "income" ? { ...t, type: "expense", amount: -t.amount } : t);
/** Sorte de catégorie d'une opération. */
export const categoryKind = (t: { type: string; refund?: boolean }) => (t.refund && t.type === "income" ? "expense" : t.type);

export interface SavingsRule { category: string; accounts: Set<string> }
/** Un virement vers un livret met de l'argent de côté, comme « VIR LIVRET A » lu dans un relevé ; le retour en reprend. */
export function asSaving<T extends { type: string; amount: number; category: string; accountId?: string; toAccountId?: string | null }>(t: T, rule: SavingsRule | null): T {
  if (!rule || t.type !== "transfer" || !t.accountId || !t.toAccountId) return t;
  const from = rule.accounts.has(t.accountId), to = rule.accounts.has(t.toAccountId);
  return from === to ? t : { ...t, type: "expense", category: rule.category, amount: to ? t.amount : -t.amount };
}

/** Range `value` dans la liste de `key`. */
export const push = <K, T>(map: Map<K, T[]>, key: K, value: T) => { const list = map.get(key); if (list) list.push(value); else map.set(key, [value]); };

/** Un paiement réparti entre plusieurs catégories redevient une seule ligne, dans sa plus grosse catégorie. Pour tout ce qui regarde le paiement et non la catégorie. */
export function joinSplits<T extends { amount: number; category: string; splitId?: string | null }>(txs: T[]): T[] {
  const groups = new Map<string, T[]>();
  for (const t of txs) if (t.splitId) push(groups, t.splitId, t);
  const seen = new Set<string>();
  return txs.flatMap((t) => {
    if (!t.splitId) return [t];
    if (seen.has(t.splitId)) return [];
    seen.add(t.splitId);
    const parts = groups.get(t.splitId)!;
    return [{ ...t, amount: sum(parts.map((p) => p.amount)), category: parts.reduce((a, p) => (p.amount > a.amount ? p : a)).category }];
  });
}

/** Catégorie hors dépenses et revenus ; « savings » pour l'argent mis de côté. */
export interface NeutralLookup { (category: string, type: string): boolean | "savings" }

export interface CategoryTotal { name: string; total: number; count: number; share: number }
export interface MerchantTotal { key: string; name: string; total: number; count: number; category: string }

export interface Totals { income: number; expense: number; saved: number; net: number; savingsRate: number | null }

/** Revenus, dépenses et argent mis de côté. Les virements entre ses propres comptes ne comptent pas. */
export function totals(txs: ReportTx[], isNeutral: NeutralLookup): Totals {
  let income = 0, expense = 0, saved = 0;
  for (const t of txs) {
    if (t.type === "transfer") continue;
    const neutral = isNeutral(t.category, t.type);
    if (neutral) {
      if (neutral === "savings") saved += t.type === "expense" ? t.amount : -t.amount;
    } else if (t.type === "income") income += t.amount;
    else expense += t.amount;
  }
  income = round2(income); expense = round2(expense);
  return { income, expense, saved: round2(saved), net: round2(income - expense), savingsRate: income > 0 ? (income - expense) / income : null };
}

export function byCategory(txs: ReportTx[], type: "expense" | "income", isNeutral: NeutralLookup): CategoryTotal[] {
  const map = new Map<string, { total: number; count: number }>();
  for (const t of txs) {
    if (t.type !== type || isNeutral(t.category, t.type)) continue;
    const c = map.get(t.category) ?? { total: 0, count: 0 };
    c.total += t.amount; c.count++;
    map.set(t.category, c);
  }
  // Une catégorie remboursée au-delà de ses dépenses est négative : elle ne pèse pas dans les parts.
  const all = sum([...map.values()].map((c) => Math.max(0, c.total)));
  return [...map].map(([name, c]) => ({ name, total: round2(c.total), count: c.count, share: all ? Math.max(0, c.total) / all : 0 })).sort((a, b) => b.total - a.total);
}

export function topMerchants(txs: ReportTx[], isNeutral: NeutralLookup, limit = 8): MerchantTotal[] {
  const map = new Map<string, MerchantTotal>(), splits = new Set<string>();
  for (const t of txs) {
    if (t.type !== "expense" || isNeutral(t.category, t.type)) continue;
    const key = merchantKey(t.description);
    const m = map.get(key) ?? { key, name: withoutMonth(cleanLabel(t.description)), total: 0, count: 0, category: t.category };
    m.total = round2(m.total + t.amount);
    if (!t.splitId || !splits.has(t.splitId)) m.count++;
    if (t.splitId) splits.add(t.splitId);
    map.set(key, m);
  }
  return [...map.values()].filter((m) => m.total > 0).sort((a, b) => b.total - a.total).slice(0, limit);
}

/** Mois où il y a des opérations. Un mois jamais importé n'est pas un mois à 0 €. */
export const coveredMonths = (txs: { date: Day }[]) => new Set(txs.map((t) => monthOf(t.date)));

export function monthlySeries(txs: ReportTx[], from: Month, to: Month, isNeutral: NeutralLookup) {
  const groups = new Map<Month, ReportTx[]>();
  for (const t of txs) push(groups, monthOf(t.date), t);
  return monthRange(from, to).map((month) => ({ month, ...totals(groups.get(month) ?? [], isNeutral) }));
}

export interface MonthTable { months: Month[]; rows: { name: string; amounts: number[]; total: number; average: number | null }[]; totals: number[] }

/** Chaque catégorie de dépense, mois par mois. Sans les mois à venir ni ceux d'avant la première opération. Moyenne sur les mois terminés et renseignés. */
export function categoryMonths(txs: ReportTx[], from: Month, to: Month, now: Month, isNeutral: NeutralLookup): MonthTable | null {
  const covered = [...coveredMonths(txs)].sort();
  if (!covered.length) return null;
  const last = to < now || covered[covered.length - 1] > now ? to : now;
  const months = monthRange(covered[0] > from ? covered[0] : from, last);
  if (months.length < 2) return null;
  const at = new Map(months.map((m, i) => [m, i])), map = new Map<string, number[]>();
  for (const t of txs) {
    const i = at.get(monthOf(t.date));
    if (t.type !== "expense" || i === undefined || isNeutral(t.category, t.type)) continue;
    const row = map.get(t.category) ?? months.map(() => 0);
    row[i] = round2(row[i] + t.amount); map.set(t.category, row);
  }
  const done = months.flatMap((m, i) => (m < now && covered.includes(m) ? [i] : []));
  const rows = [...map].map(([name, amounts]) => ({ name, amounts, total: sum(amounts), average: done.length ? round2(sum(done.map((i) => amounts[i])) / done.length) : null })).sort((a, b) => b.total - a.total);
  return rows.length ? { months, rows, totals: months.map((_, i) => sum(rows.map((r) => r.amounts[i]))) } : null;
}

/** Dépenses cumulées jour par jour. */
export function cumulative(txs: ReportTx[], from: Day, to: Day, isNeutral: NeutralLookup): { date: Day; total: number }[] {
  const perDay = new Map<Day, number>();
  for (const t of txs) if (t.type === "expense" && !isNeutral(t.category, t.type)) perDay.set(t.date, (perDay.get(t.date) ?? 0) + t.amount);
  const n = Math.min(daysBetween(from, to), 400);
  let running = 0;
  return Array.from({ length: n + 1 }, (_, i) => { const date = addDays(from, i); running = round2(running + (perDay.get(date) ?? 0)); return { date, total: running }; });
}

/** Période de comparaison : le mois d'avant pour un mois entier, sinon la même durée juste avant. */
export function previousPeriod(from: Day, to: Day): { from: Day; to: Day } {
  if (from === monthStart(monthOf(from)) && to === monthEnd(monthOf(to))) {
    const n = monthRange(monthOf(from), monthOf(to)).length;
    return { from: monthStart(addMonths(monthOf(from), -n)), to: monthEnd(addMonths(monthOf(from), -1)) };
  }
  const length = daysBetween(from, to) + 1;
  return { from: addDays(from, -length), to: addDays(from, -1) };
}

/** Même moment de la période d'avant : le 24 décembre se compare au 24 novembre, ou au 24 juin sur six mois. */
export function samePoint(from: Day, to: Day, now: Day): Day {
  const before = previousPeriod(from, to);
  const whole = from === monthStart(monthOf(from)) && to === monthEnd(monthOf(to));
  const day = whole ? addMonthsToDay(now, -monthRange(monthOf(from), monthOf(to)).length) : addDays(before.from, daysBetween(from, now));
  return day < before.to ? day : before.to;
}

/** Les opérations couvrent-elles toute la période ? Chaque mois renseigné, et rien ne commence en cours de route. */
export function isCovered(txs: { date: Day }[], from: Day, to: Day): boolean {
  const covered = coveredMonths(txs);
  return monthRange(monthOf(from), monthOf(to)).every((m) => covered.has(m)) && txs.some((t) => t.date <= addDays(from, 7));
}

export type BigExpense = ReportTx & { times: number };
/** Les plus grosses dépenses. Un même paiement répété, comme un loyer, tient sur une ligne. */
export function biggestExpenses(txs: ReportTx[], isNeutral: NeutralLookup, count: number): BigExpense[] {
  const groups = new Map<string, BigExpense>();
  for (const t of joinSplits(txs.filter((x) => x.type === "expense" && x.amount > 0 && !isNeutral(x.category, x.type)))) {
    const key = `${merchantKey(t.description)}|${t.amount}`, g = groups.get(key);
    groups.set(key, { ...(g && g.date > t.date ? g : t), times: (g?.times ?? 0) + 1 });
  }
  return [...groups.values()].sort((a, b) => b.amount - a.amount).slice(0, count);
}

export interface Trend { type: "expense" | "income"; months: { month: Month; amount: number }[]; average: number }

/** Mois par mois, pour une catégorie ou un commerçant. Moyenne sur les mois terminés, dès la première opération, sans les mois où rien n'a été importé (`covered`). */
export function trend(txs: Pick<ReportTx, "date" | "type" | "amount">[], end: Month, now: Month, type?: string, covered?: Set<Month>, count = 12): Trend | null {
  const total = (t: string) => sum(txs.filter((x) => x.type === t).map((x) => x.amount));
  const kind = type === "income" || type === "expense" ? type : total("income") > total("expense") ? "income" : "expense";
  const list = txs.filter((x) => x.type === kind && monthOf(x.date) <= end);
  const first = list.reduce((m, x) => (monthOf(x.date) < m ? monthOf(x.date) : m), end), from = addMonths(end, 1 - count);
  const months = monthRange(first > from ? first : from, end).map((month) => ({ month, amount: sum(list.filter((x) => monthOf(x.date) === month).map((x) => x.amount)) }));
  if (months.filter((m) => m.amount > 0).length < 2) return null;
  const done = months.filter((m) => m.month < now && (!covered || covered.has(m.month)));
  return { type: kind, months, average: done.length ? round2(sum(done.map((m) => m.amount)) / done.length) : 0 };
}
