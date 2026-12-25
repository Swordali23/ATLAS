import { addMonths, daysInMonth, monthOf, monthRange, type Day, type Month } from "@/lib/dates";
import { round2, sum } from "@/lib/money";

export interface BudgetLine { month: Month; amount: number }

/** Montant qui vaut avant le premier mois budgété. Sert à l'affichage, jamais au report. */
export const BEFORE: Month = "0000-01";

/**
 * Budget en vigueur pour un mois : la dernière ligne à cette date. Avant la première
 * ligne, on montre le premier budget défini, pour pouvoir juger un relevé plus ancien.
 */
export function budgetFor(lines: BudgetLine[], month: Month): number {
  const sorted = [...lines].sort((a, b) => a.month.localeCompare(b.month));
  let amount = sorted[0]?.amount ?? 0;
  for (const l of sorted) if (l.month <= month) amount = l.amount;
  return amount;
}

/**
 * Lignes à écrire quand on change un budget.
 * « Seulement ce mois » rétablit l'ancien montant le mois suivant.
 * « Chaque mois » remplace l'ancien montant partout ensuite, sans toucher aux mois réglés autrement.
 */
export function budgetChanges(lines: BudgetLine[], month: Month, amount: number, scope: "from" | "only"): BudgetLine[] {
  const changes: BudgetLine[] = [{ month, amount }];
  const sorted = [...lines].sort((a, b) => a.month.localeCompare(b.month));
  if (scope === "from") {
    const old = budgetFor(lines, month);
    for (const l of sorted) if (l.month > month && l.amount === old) changes.push({ month: l.month, amount });
  }
  if (scope === "only") {
    const next = addMonths(month, 1);
    if (!lines.some((l) => l.month === next)) changes.push({ month: next, amount: budgetFor(lines, next) });
    // Sans cette ligne, un premier budget « seulement ce mois » s'appliquerait aussi au passé.
    if (!sorted.length || sorted[0].month >= month) changes.push({ month: BEFORE, amount: sorted[0]?.amount ?? 0 });
  }
  return changes;
}

/** Prochain mois réglé à un autre montant que celui de ce mois. */
export function nextChange(lines: BudgetLine[], month: Month): BudgetLine | null {
  const now = budgetFor(lines, month);
  return [...lines].sort((a, b) => a.month.localeCompare(b.month)).find((l) => l.month > month && l.amount !== now) ?? null;
}

/** Reste (ou dépassement) reporté des mois précédents, 12 mois au plus. Un mois sans aucune opération (`covered`) n'a pas été importé : il ne laisse aucun reste. */
export function carryOver(lines: BudgetLine[], spentByMonth: Record<Month, number>, month: Month, covered?: Set<Month>): number {
  const first = lines.filter((l) => l.month !== BEFORE && l.amount > 0).map((l) => l.month).sort()[0];
  if (!first) return 0;
  const limit = addMonths(month, -12);
  const from = first > limit ? first : limit;
  return sum(monthRange(from, addMonths(month, -1)).filter((m) => !covered || covered.has(m)).map((m) => budgetFor(lines, m) - (spentByMonth[m] ?? 0)));
}

export type BudgetState = "none" | "ok" | "warn" | "over";

/** « warn » à partir de 85 % du budget. Dépensé au montant près (un loyer), tout va bien. */
export function budgetState(spent: number, available: number): BudgetState {
  if (available <= 0) return spent > 0 ? "over" : "none";
  if (Math.abs(spent - available) < 1) return "ok";
  const r = spent / available;
  return r > 1 ? "over" : r >= 0.85 ? "warn" : "ok";
}

/** Part du mois écoulée, entre 0 et 1. */
export function monthProgress(month: Month, today: Day): number {
  const current = monthOf(today);
  if (month < current) return 1;
  if (month > current) return 0;
  return Number(today.slice(8)) / daysInMonth(month);
}

/** Jours restants, aujourd'hui compris. */
export function daysLeft(month: Month, today: Day): number {
  const current = monthOf(today);
  if (month < current) return 0;
  if (month > current) return daysInMonth(month);
  return daysInMonth(month) - Number(today.slice(8)) + 1;
}

/** Budget conseillé : moyenne des mois passés, arrondie à un chiffre facile à retenir. */
export function suggestBudget(monthly: number[]): number {
  const used = monthly.filter((v) => v > 0);
  if (!used.length) return 0;
  const avg = monthly.reduce((a, b) => a + b, 0) / monthly.length;
  const step = avg < 50 ? 5 : avg < 300 ? 10 : 50;
  return Math.max(step, Math.ceil(round2(avg) / step) * step);
}
