import { addDays, addMonthsToDay, daysBetween, type Day } from "@/lib/dates";
import { merchantKey } from "@/lib/import/labels";
import { round2 } from "@/lib/money";
import { levenshtein } from "@/lib/text";

export const FREQUENCIES = {
  daily: { label: "Tous les jours", perYear: 365 },
  weekly: { label: "Chaque semaine", perYear: 52 },
  biweekly: { label: "Toutes les 2 semaines", perYear: 26 },
  monthly: { label: "Chaque mois", perYear: 12 },
  quarterly: { label: "Chaque trimestre", perYear: 4 },
  yearly: { label: "Chaque année", perYear: 1 },
} as const;
export type Frequency = keyof typeof FREQUENCIES;

export const monthlyCost = (amount: number, f: Frequency) => round2((amount * FREQUENCIES[f].perYear) / 12);

/** Échéance suivante. `anchor` garde le jour d'origine : le 31 reste le 31 après un mois de 30 jours. */
export function nextDue(current: Day, f: Frequency, anchor = Number(current.slice(8))): Day {
  switch (f) {
    case "daily": return addDays(current, 1);
    case "weekly": return addDays(current, 7);
    case "biweekly": return addDays(current, 14);
    case "monthly": return addMonthsToDay(current, 1, anchor);
    case "quarterly": return addMonthsToDay(current, 3, anchor);
    case "yearly": return addMonthsToDay(current, 12, anchor);
  }
}

/** Toutes les échéances jusqu'à `until` compris. */
export function dueDates(from: Day, f: Frequency, until: Day, anchor?: number, max = 400): Day[] {
  const out: Day[] = [];
  for (let d = from; d <= until && out.length < max; d = nextDue(d, f, anchor)) out.push(d);
  return out;
}

export interface Occurrence { id: string; date: Day; amount: number; description: string; category: string; type: string; accountId: string }

export interface Detected {
  key: string; description: string; category: string; type: string; accountId: string;
  frequency: Frequency; amount: number; count: number; lastDate: Day; nextDate: Day; previousAmount: number | null;
}

const RHYTHMS: { f: Frequency; min: number; max: number; needed: number }[] = [
  { f: "weekly", min: 6, max: 8, needed: 4 },
  { f: "biweekly", min: 13, max: 16, needed: 4 },
  { f: "monthly", min: 26, max: 35, needed: 3 },
  { f: "quarterly", min: 84, max: 98, needed: 3 },
  { f: "yearly", min: 355, max: 376, needed: 2 },
];

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

/** Repère abonnements, loyers et salaires dans l'historique. */
export function detectRecurring(operations: Occurrence[], today: Day): Detected[] {
  const groups: { key: string; type: string; items: Occurrence[] }[] = [];
  for (const op of [...operations].sort((a, b) => a.date.localeCompare(b.date))) {
    if (op.type === "transfer") continue;
    const key = merchantKey(op.description);
    if (key.length < 2) continue;
    const g = groups.find((x) => x.type === op.type && (x.key === key || (key.length >= 6 && x.key.length >= 6 && levenshtein(x.key, key) < 3)));
    if (g) g.items.push(op); else groups.push({ key, type: op.type, items: [op] });
  }

  const found: Detected[] = [];
  for (const g of groups) {
    const items = g.items.filter((it, i) => i === 0 || it.date !== g.items[i - 1].date);
    // Un commerçant fréquenté au hasard ne passe pas : il faut un rythme régulier.
    const gaps = items.slice(1).map((it, i) => daysBetween(items[i].date, it.date));
    if (!gaps.length) continue;
    const rhythm = RHYTHMS.find((r) => items.length >= r.needed && median(gaps) >= r.min && median(gaps) <= r.max
      && gaps.filter((x) => x >= r.min && x <= r.max).length / gaps.length >= 0.75);
    if (!rhythm) continue;
    const amounts = items.map((i) => i.amount);
    const last = items[items.length - 1];
    const typical = median(amounts);
    // Montants proches (±5 %), ou un seul changement de prix ; plus souple pour un salaire.
    const tolerance = g.type === "income" ? 0.35 : 0.05;
    const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.5, b * tolerance);
    const steady = amounts.filter((a) => near(a, typical)).length / amounts.length >= 0.75;
    const steps = amounts.slice(1).filter((a, i) => !near(a, amounts[i])).length;
    if (!steady && steps > 1) continue;
    // Arrêté depuis longtemps : ce n'est plus un abonnement.
    if (daysBetween(last.date, today) > rhythm.max * 1.6) continue;
    const previous = [...amounts].reverse().find((a) => Math.abs(a - last.amount) > 0.01) ?? null;
    found.push({
      key: `${g.type}:${g.key}`, description: last.description, category: last.category, type: g.type, accountId: last.accountId,
      frequency: rhythm.f, amount: last.amount, count: items.length, lastDate: last.date,
      nextDate: nextDue(last.date, rhythm.f), previousAmount: g.type === "expense" ? previous : null,
    });
  }
  return found.sort((a, b) => monthlyCost(b.amount, b.frequency) - monthlyCost(a.amount, a.frequency));
}

export interface Planned { type: string; amount: number; frequency: Frequency; startDate: Day; nextDue: Day; isActive: boolean }
export interface Forecast { end: number; low: number; lowDate: Day; count: number }

/** Solde attendu d'un compte jusqu'à `until`, d'après ses seules échéances. Les mouvements d'un même jour se compensent. */
export function forecast(balance: number, items: Planned[], today: Day, until: Day): Forecast {
  const days = new Map<Day, number>();
  let count = 0;
  for (const i of items) {
    if (!i.isActive) continue;
    for (const d of dueDates(i.nextDue, i.frequency, until, Number(i.startDate.slice(8)))) {
      if (d <= today) continue;
      days.set(d, (days.get(d) ?? 0) + (i.type === "income" ? i.amount : -i.amount));
      count++;
    }
  }
  let end = balance, low = balance, lowDate = today;
  for (const [d, v] of [...days].sort((a, b) => a[0].localeCompare(b[0]))) {
    end = round2(end + v);
    if (end < low) { low = end; lowDate = d; }
  }
  return { end, low, lowDate, count };
}
