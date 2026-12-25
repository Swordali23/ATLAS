import { round2 } from "@/lib/money";
import type { Month } from "@/lib/dates";

export interface WealthPoint { month: Month; cash: number; investments: number; realEstate: number; others: number; debts: number; net: number; estimated?: boolean }

/** Net : tout, crédits déduits. Brut : tout ce que vous possédez. Financier : sans l'immobilier ni les autres biens, ni les crédits. */
export type WealthView = "net" | "brut" | "financier";
export function viewOf<T extends WealthPoint>(p: T, view: WealthView): T {
  if (view === "net") return p;
  const kept = view === "brut" ? { ...p, debts: 0 } : { ...p, realEstate: 0, others: 0, debts: 0 };
  return { ...kept, net: round2(kept.cash + kept.investments + kept.realEstate + kept.others) };
}

export type Period = "6" | "year" | "12" | "36" | "all";
export const PERIODS: { value: Period; label: string }[] = [{ value: "6", label: "6 mois" }, { value: "year", label: "Cette année" }, { value: "12", label: "1 an" }, { value: "36", label: "3 ans" }, { value: "all", label: "Tout" }];

/** Points d'une période, point de départ compris : « 1 an » part de la fin du même mois, un an plus tôt. */
export function sliceOf<T extends WealthPoint>(history: T[], period: Period): T[] {
  if (period === "all" || !history.length) return history;
  if (period !== "year") return history.slice(-Number(period) - 1);
  const year = history[history.length - 1].month.slice(0, 4), first = history.findIndex((p) => p.month.startsWith(year));
  return history.slice(Math.max(0, first - 1));
}

/** Périodes qui montrent quelque chose de différent, vu la longueur de l'historique. */
export function periodsFor(history: WealthPoint[]) {
  const size = (p: Period) => sliceOf(history, p).length, seen = new Set<number>();
  // En décembre, « cette année » et « 1 an » montrent la même chose : on garde « 1 an ».
  return PERIODS.filter((p) => p.value !== "year" || size("year") !== size("12")).filter((p) => { const n = size(p.value); if (n < 2 || seen.has(n)) return false; seen.add(n); return true; });
}

/** D'où vient la variation entre deux dates : chaque part s'ajoute aux autres pour donner le total. */
export function changes(from: WealthPoint, to: WealthPoint): { key: "cash" | "investments" | "realEstate" | "others" | "debts"; amount: number }[] {
  const parts = (["cash", "investments", "realEstate", "others"] as const).map((key) => ({ key, amount: round2(to[key] - from[key]) }));
  return [...parts, { key: "debts" as const, amount: round2(from.debts - to.debts) }].filter((p) => Math.abs(p.amount) >= 0.5);
}
