import { monthOf, monthsBetween, type Day } from "@/lib/dates";
import { round2, sum } from "@/lib/money";

export interface GoalFunding { id: string; name: string; targetAmount: number; accountId: string | null; currentAmount: number; balance: number }

/**
 * Argent réuni pour chaque objectif. Plusieurs objectifs sur un même livret se partagent son solde,
 * du plus ancien au plus récent : le même euro ne compte pas deux fois. Le dernier garde le surplus.
 */
export function shareBalances(goals: GoalFunding[]): Map<string, { current: number; after: string[] }> {
  const out = new Map<string, { current: number; after: string[] }>();
  for (const g of goals) {
    if (!g.accountId) { out.set(g.id, { current: g.currentAmount, after: [] }); continue; }
    const same = goals.filter((x) => x.accountId === g.accountId), before = same.slice(0, same.indexOf(g));
    const left = Math.max(0, round2(g.balance - sum(before.map((x) => x.targetAmount))));
    out.set(g.id, { current: g === same[same.length - 1] ? left : Math.min(left, g.targetAmount), after: before.map((x) => x.name) });
  }
  return out;
}

/** À mettre de côté chaque mois pour finir à la date voulue. Rien sans date, une fois atteint, ou la date passée. */
export function monthlyNeed(g: { current: number; targetAmount: number; deadline: Day | null }, today: Day): number {
  if (!g.deadline || g.deadline < today || g.current >= g.targetAmount) return 0;
  return (g.targetAmount - g.current) / Math.max(1, monthsBetween(monthOf(today), monthOf(g.deadline)));
}
