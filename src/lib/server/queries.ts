import "server-only";
import type { Prisma } from "@prisma/client";
import { budgetFor, budgetState, carryOver, daysLeft, monthProgress, nextChange, suggestBudget } from "@/lib/budget";
import { FALLBACK_CATEGORY, SAVINGS_CATEGORY } from "@/lib/categories";
import { checkExpenses, historyStart } from "@/lib/checks";
import { addMonths, monthEnd, monthOf, monthRange, monthStart, today, toDate, toDay, type Day, type Month } from "@/lib/dates";
import { round2, sum } from "@/lib/money";
import { merchantKey } from "@/lib/import/labels";
import { pendingDates, type Frequency } from "@/lib/recurring";
import { asSaving, asSpending, biggestExpenses, byCategory, categoryKind, categoryMonths, coveredMonths, cumulative, isCovered, monthlySeries, previousPeriod, samePoint, topMerchants, totals, type ReportTx, type SavingsRule } from "@/lib/report";
import { getRates } from "@/lib/server/market";
import { prisma } from "@/lib/prisma";

export const TX_INCLUDE = { account: { select: { name: true, color: true, currency: true } } } satisfies Prisma.TransactionInclude;
type TxRow = Prisma.TransactionGetPayload<{ include: typeof TX_INCLUDE }>;

export const serializeTx = (t: TxRow) => ({
  id: t.id, accountId: t.accountId, toAccountId: t.toAccountId, type: t.type as "income" | "expense" | "transfer", amount: t.amount,
  description: t.description, rawLabel: t.rawLabel, category: t.category, date: toDay(t.date), notes: t.notes, refund: t.refund, splitId: t.splitId, splitTotal: t.splitTotal, importBatchId: t.importBatchId, account: t.account,
});
export type TxDto = ReturnType<typeof serializeTx>;

/** Opérations complètes, dans l'ordre des identifiants : on cherche sur peu de colonnes, on ne lit en entier que ce qui s'affiche. */
export async function loadByIds(ids: string[]): Promise<TxDto[]> {
  const found = new Map((await prisma.transaction.findMany({ where: { id: { in: ids } }, include: TX_INCLUDE })).map((t) => [t.id, serializeTx(t)]));
  return ids.flatMap((id) => found.get(id) ?? []);
}

/** Opérations d'une sorte de catégorie : un remboursement compte avec les dépenses. */
export const ofKind = (kind: string): Prisma.TransactionWhereInput => (kind === "expense" ? { OR: [{ type: "expense" }, { type: "income", refund: true }] } : { type: kind, refund: false });

export async function listCategories() {
  const [categories, counts] = await Promise.all([
    prisma.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.transaction.groupBy({ by: ["category", "type", "refund"], _count: true }),
  ]);
  const n = new Map<string, number>();
  for (const c of counts) { const k = `${categoryKind(c)}:${c.category}`; n.set(k, (n.get(k) ?? 0) + c._count); }
  return categories.map((c) => ({ id: c.id, name: c.name, kind: c.kind as "expense" | "income", icon: c.icon, color: c.color, isNeutral: c.isNeutral, rollover: c.rollover, isArchived: c.isArchived, slug: c.slug, count: n.get(`${c.kind}:${c.name}`) ?? 0 }));
}
export type CategoryDto = Awaited<ReturnType<typeof listCategories>>[number];

export async function neutralLookup() {
  const map = new Map((await prisma.category.findMany({ where: { isNeutral: true } })).map((c) => [`${c.kind}:${c.name}`, c.slug === SAVINGS_CATEGORY ? "savings" as const : true]));
  return (category: string, type: string) => map.get(`${type}:${category}`) ?? false;
}

/** Livrets et nom actuel de la catégorie Épargne. Absente, ou comptée comme une dépense ordinaire : les virements restent neutres. */
export async function savingsRule(): Promise<SavingsRule | null> {
  const [category, accounts] = await Promise.all([
    prisma.category.findFirst({ where: { slug: SAVINGS_CATEGORY, kind: "expense", isNeutral: true } }), prisma.account.findMany({ where: { type: "savings" }, select: { id: true } }),
  ]);
  return category && accounts.length ? { category: category.name, accounts: new Set(accounts.map((a) => a.id)) } : null;
}

/** Valeur en euros d'un montant tenu dans la devise d'un compte. */
export async function euroConverter() {
  const rates = await getRates((await prisma.account.findMany({ distinct: ["currency"], select: { currency: true } })).map((a) => a.currency));
  return (amount: number, currency: string) => (currency === "EUR" ? amount : round2(amount * (rates[currency] ?? 1)));
}

/** Opérations d'une période, en euros. Un remboursement y est une dépense négative. */
export async function loadTx(from: Day, to: Day, accountId?: string): Promise<ReportTx[]> {
  const [euros, savings] = await Promise.all([euroConverter(), savingsRule()]);
  const rows = await prisma.transaction.findMany({
    where: { date: { gte: toDate(from), lte: toDate(to) }, ...(accountId && { accountId }) },
    select: { id: true, date: true, type: true, refund: true, amount: true, category: true, description: true, accountId: true, toAccountId: true, splitId: true, account: { select: { currency: true } } },
    orderBy: { date: "asc" },
  });
  return rows.map(({ account, ...r }) => asSaving(asSpending({ ...r, amount: euros(r.amount, account.currency), date: toDay(r.date) }), savings));
}

// ─── Budget du mois ──────────────────────────────────────────────────────────

export async function getBudget(month: Month) {
  const now = today();
  const from = monthStart(addMonths(month, -12));
  const [categories, txs, isNeutral, recurring, euros, lastDates] = await Promise.all([
    prisma.category.findMany({ where: { kind: "expense" }, include: { budgets: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    loadTx(from, monthEnd(month)), neutralLookup(),
    prisma.recurringTransaction.findMany({ where: { isActive: true, type: "expense" }, include: { account: { select: { currency: true } } } }), euroConverter(),
    prisma.transaction.groupBy({ by: ["accountId"], _max: { date: true } }),
  ]);
  const spent = new Map<string, Record<Month, number>>();
  for (const t of txs) {
    if (t.type !== "expense") continue;
    const m = spent.get(t.category) ?? {};
    m[monthOf(t.date)] = round2((m[monthOf(t.date)] ?? 0) + t.amount);
    spent.set(t.category, m);
  }
  // Mois passés réellement renseignés, pour ne pas diluer les moyennes.
  const covered = coveredMonths(txs);
  const firstMonth = txs.length ? monthOf(txs[0].date) : month;
  const past = monthRange(firstMonth > addMonths(month, -6) ? firstMonth : addMonths(month, -6), addMonths(month, -1)).filter((m) => covered.has(m));

  // Ce qui reste à payer dans le mois : les échéances à venir, et celles tombées depuis le dernier relevé.
  const known = new Map(lastDates.map((l) => [l.accountId, l._max.date ? toDay(l._max.date) : now])), seen = new Map<string, Day>();
  for (const t of txs) if (t.type === "expense" && t.amount > 0) seen.set(`${t.accountId}|${merchantKey(t.description)}`, t.date);
  const planned = month < monthOf(now) ? [] : recurring.map((r) => {
    const last = known.get(r.accountId) ?? now;
    const dates = pendingDates({ frequency: r.frequency as Frequency, startDate: toDay(r.startDate), nextDue: toDay(r.nextDue), autoApply: r.autoApply, lastSeen: seen.get(`${r.accountId}|${merchantKey(r.description)}`) }, now, monthEnd(month), last < now ? last : now);
    return { category: r.category, amount: dates.filter((d) => monthOf(d) === month).length * euros(r.amount, r.account.currency) };
  });

  const items = categories.map((c) => {
    const history = spent.get(c.name) ?? {};
    const lines = c.budgets.map((b) => ({ month: b.month, amount: b.amount }));
    const budget = budgetFor(lines, month);
    const carry = c.rollover && budget > 0 ? carryOver(lines, history, month, covered) : 0;
    const used = history[month] ?? 0;
    const available = round2(budget + carry);
    const values = past.map((m) => history[m] ?? 0);
    const upcoming = sum(planned.filter((r) => r.category === c.name).map((r) => r.amount));
    return {
      id: c.id, name: c.name, slug: c.slug, icon: c.icon, color: c.color, isNeutral: c.isNeutral, rollover: c.rollover, isArchived: c.isArchived,
      budget, next: nextChange(lines, month), carry, available, spent: used, left: round2(available - used), upcoming, state: budget > 0 || carry !== 0 ? budgetState(used, available) : "none" as const,
      average: values.length ? round2(sum(values) / values.length) : 0, suggestion: suggestBudget(values),
    };
  }).filter((c) => !c.isArchived || c.spent !== 0 || c.budget > 0);

  const thisMonth = txs.filter((t) => monthOf(t.date) === month);
  const t = totals(thisMonth, isNeutral);
  const pastTotals = past.map((m) => totals(txs.filter((x) => monthOf(x.date) === m), isNeutral));
  // L'épargne prévue compte dans le revenu réparti, pas dans ce qui reste à dépenser.
  const budgeted = items.filter((c) => (c.budget > 0 || c.carry !== 0) && !c.isNeutral);
  const allocated = sum(items.map((c) => c.budget));
  const available = sum(budgeted.map((c) => c.available));
  const spentInBudget = sum(budgeted.map((c) => c.spent));
  const left = round2(available - spentInBudget);
  const days = daysLeft(month, now);
  const upcoming = sum(budgeted.map((c) => c.upcoming));
  return {
    month, items, income: t.income, expense: t.expense, saved: t.saved,
    averageIncome: pastTotals.length ? round2(sum(pastTotals.map((p) => p.income)) / pastTotals.length) : 0,
    allocated, available, spent: spentInBudget, left, upcoming,
    unbudgeted: sum(items.filter((c) => !budgeted.includes(c) && !c.isNeutral).map((c) => c.spent)),
    days, perDay: days > 0 ? Math.max(0, round2((left - upcoming) / days)) : 0,
    progress: monthProgress(month, now), state: budgeted.length ? budgetState(spentInBudget, available) : ("none" as const),
    hasHistory: past.length > 0, series: monthlySeries(txs, addMonths(month, -5) < firstMonth ? firstMonth : addMonths(month, -5), month, isNeutral),
  };
}
export type BudgetDto = Awaited<ReturnType<typeof getBudget>>;

const DISMISSED = "checks:dismissed";
export async function dismissedChecks(): Promise<string[]> {
  const s = await prisma.setting.findUnique({ where: { key: DISMISSED } });
  return s ? (JSON.parse(s.value) as string[]) : [];
}

/** « C'est normal » : le point ne revient plus. Les 500 derniers sont gardés. */
export async function dismissCheck(id: string, dismissed: boolean) {
  const others = (await dismissedChecks()).filter((x) => x !== id);
  const value = JSON.stringify((dismissed ? [...others, id] : others).slice(-500));
  await prisma.setting.upsert({ where: { key: DISMISSED }, update: { value }, create: { key: DISMISSED, value } });
}

// ─── Bilan d'une période ─────────────────────────────────────────────────────

export async function getReport(from: Day, to: Day, accountId?: string) {
  const before = previousPeriod(from, to);
  const since = [historyStart(from), before.from].sort()[0];
  const [isNeutral, all, slugs, dismissed] = await Promise.all([
    neutralLookup(), loadTx(since, to, accountId),
    prisma.category.findMany({ where: { kind: "expense", slug: { in: ["Frais bancaires", "Abonnements", "Sport", "Loisirs"] } }, select: { slug: true, name: true } }), dismissedChecks(),
  ]);
  const txs = all.filter((t) => t.date >= from), old = all.filter((t) => t.date >= before.from && t.date <= before.to);
  const checks = checkExpenses({ txs: all, from, to, today: today(), isNeutral, account: accountId, names: { fees: slugs.find((c) => c.slug === "Frais bancaires")?.name, subscriptions: slugs.filter((c) => c.slug !== "Frais bancaires").map((c) => c.name), fallback: FALLBACK_CATEGORY } });
  // Période en cours : on compare avec l'avant arrêté au même jour, pas avec un mois entier.
  const now = today(), partial = from <= now && now < to;
  const until = partial ? samePoint(from, to, now) : before.to;
  const comparable = old.filter((t) => t.date <= until);
  // Relevés importés en partie seulement : comparer donnerait une fausse hausse.
  const hasData = comparable.length > 0 && isCovered(all, before.from, until);
  const prev = totals(comparable, isNeutral);
  const prevCats = new Map(byCategory(comparable, "expense", isNeutral).map((c) => [c.name, c.total]));
  const months = monthRange(monthOf(from), monthOf(to));
  return {
    from, to, previous: { ...before, ...prev, partial, hasData }, count: txs.length,
    totals: totals(txs, isNeutral),
    expenses: byCategory(txs, "expense", isNeutral).map((c) => ({ ...c, previous: prevCats.get(c.name) ?? 0 })),
    incomes: byCategory(txs, "income", isNeutral),
    merchants: topMerchants(txs, isNeutral, 20),
    checks: checks.list.filter((c) => !dismissed.includes(c.id)), subscriptions: checks.subscriptions, pastMonths: checks.months,
    biggest: biggestExpenses(txs, isNeutral, 6),
    uncategorized: txs.filter((t) => t.category === FALLBACK_CATEGORY && t.type !== "transfer").length,
    months: months.length > 1 ? monthlySeries(txs, months[0], months[months.length - 1], isNeutral) : [],
    table: months.length > 1 ? categoryMonths(txs, months[0], months[months.length - 1], monthOf(now), isNeutral) : null,
    curve: cumulative(txs, from, to, isNeutral), previousCurve: hasData ? cumulative(old, before.from, before.to, isNeutral) : [],
  };
}
export type ReportDto = Awaited<ReturnType<typeof getReport>>;

/** Dépense mensuelle moyenne des mois complets récents. */
export async function averageMonthly() {
  const month = monthOf(today());
  const isNeutral = await neutralLookup();
  const txs = await loadTx(monthStart(addMonths(month, -6)), today());
  if (!txs.length) return { income: 0, expense: 0, net: 0, months: 0 };
  const first = monthOf(txs[0].date);
  const covered = coveredMonths(txs);
  const full = monthRange(first, addMonths(month, -1)).filter((m) => covered.has(m));
  const range = full.length ? full : [month];
  const all = range.map((m) => totals(txs.filter((t) => monthOf(t.date) === m), isNeutral));
  const avg = (k: "income" | "expense" | "net") => round2(sum(all.map((a) => a[k])) / all.length);
  return { income: avg("income"), expense: avg("expense"), net: avg("net"), months: full.length };
}
