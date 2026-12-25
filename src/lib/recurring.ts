import { addDays, addMonths, addMonthsToDay, daysBetween, monthEnd, monthOf, monthStart, type Day, type Month } from "@/lib/dates";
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

const previousDue = (current: Day, f: Frequency, anchor: number): Day =>
  f === "daily" ? addDays(current, -1) : f === "weekly" ? addDays(current, -7) : f === "biweekly" ? addDays(current, -14)
    : addMonthsToDay(current, -12 / FREQUENCIES[f].perYear, anchor);

/** Toutes les échéances jusqu'à `until` compris. */
export function dueDates(from: Day, f: Frequency, until: Day, anchor?: number, max = 400): Day[] {
  const out: Day[] = [];
  for (let d = from; d <= until && out.length < max; d = nextDue(d, f, anchor)) out.push(d);
  return out;
}

/** Première échéance à venir : une pause ne se rattrape pas. */
export function resumeOn(due: Day, f: Frequency, now: Day, anchor?: number): Day {
  let d = due;
  while (d < now) d = nextDue(d, f, anchor);
  return d;
}

export interface Occurrence { id: string; date: Day; amount: number; description: string; category: string; type: string; accountId: string }

export interface Detected {
  key: string; description: string; category: string; type: string; accountId: string;
  frequency: Frequency; amount: number; count: number; lastDate: Day; nextDate: Day;
  /** Dernière hausse : prix stable d'avant, première opération au nouveau prix. */
  previousAmount: number | null; raisedOn: Day; raisedId: string;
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
  const placed = new Map<string, (typeof groups)[number]>();
  for (const op of [...operations].sort((a, b) => a.date.localeCompare(b.date))) {
    if (op.type === "transfer") continue;
    const key = merchantKey(op.description);
    if (key.length < 2) continue;
    // Un libellé déjà rangé retrouve son groupe sans tout recomparer.
    const g = placed.get(`${op.type}|${key}`) ?? groups.find((x) => x.type === op.type && (x.key === key || (key.length >= 6 && x.key.length >= 6 && levenshtein(x.key, key) < 3)));
    if (g) g.items.push(op); else groups.push({ key, type: op.type, items: [op] });
    placed.set(`${op.type}|${key}`, g ?? groups[groups.length - 1]);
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
    // Une hausse quitte un prix stable pour un niveau jamais payé : ni la fin d'un mois offert, ni une facture qui varie.
    const since = amounts.findLastIndex((a) => Math.abs(a - last.amount) > 0.01) + 1;
    const before = amounts.slice(0, since), old = before.at(-1);
    const raised = old !== undefined && (before.length === 1 || Math.abs(before[before.length - 2] - old) <= 0.01) && last.amount > Math.max(...before);
    found.push({
      key: `${g.type}:${g.key}`, description: last.description, category: last.category, type: g.type, accountId: last.accountId,
      frequency: rhythm.f, amount: last.amount, count: items.length, lastDate: last.date,
      nextDate: nextDue(last.date, rhythm.f), previousAmount: g.type === "expense" && raised ? old : null, raisedOn: items[since].date, raisedId: items[since].id,
    });
  }
  return found.sort((a, b) => monthlyCost(b.amount, b.frequency) - monthlyCost(a.amount, a.frequency));
}

export interface Planned { type: string; amount: number; frequency: Frequency; startDate: Day; nextDue: Day; isActive: boolean; autoApply?: boolean; lastSeen?: Day | null }
export interface Forecast { end: number; low: number; lowDate: Day; count: number; overdue: number }

/** Écart toléré entre une échéance et son paiement réel. */
const slack = (f: Frequency) => (f === "daily" ? 0 : f === "weekly" ? 2 : f === "biweekly" ? 4 : 7);

/**
 * Échéances qui restent à payer jusqu'à `until`. `since` : dernière opération connue du compte.
 * Un rappel tombé depuis n'est encore dans aucun relevé : il reste à payer.
 */
export function pendingDates(i: Omit<Planned, "type" | "amount" | "isActive">, today: Day, until: Day, since: Day): Day[] {
  const anchor = Number(i.startDate.slice(8));
  const dates = dueDates(i.nextDue, i.frequency, until, anchor);
  if (!i.autoApply) for (let d = previousDue(i.nextDue, i.frequency, anchor); d > since && d >= i.startDate; d = previousDue(d, i.frequency, anchor)) dates.push(d);
  return dates.filter((d) => {
    if (d <= today && (i.autoApply || d <= since)) return false;
    // Déjà payé, parfois quelques jours avant la date.
    return i.autoApply || !i.lastSeen || d > addDays(i.lastSeen, slack(i.frequency));
  });
}

/**
 * Solde attendu d'un compte jusqu'à `until`, d'après ses seules échéances. Les mouvements d'un même jour se compensent.
 * Un rappel tombé depuis la dernière opération connue n'est pas encore dans le solde, il est compté aujourd'hui.
 */
export function forecast(balance: number, items: Planned[], today: Day, until: Day, since: Day = today): Forecast {
  const days = new Map<Day, number>();
  let count = 0, overdue = 0;
  for (const i of items) {
    if (!i.isActive) continue;
    for (const d of pendingDates(i, today, until, since)) {
      const day = d > today ? d : today;
      days.set(day, (days.get(day) ?? 0) + (i.type === "income" ? i.amount : -i.amount));
      count++;
      if (d <= today) overdue++;
    }
  }
  let end = round2(balance + (days.get(today) ?? 0)), low = end, lowDate = today;
  days.delete(today);
  for (const [d, v] of [...days].sort((a, b) => a[0].localeCompare(b[0]))) {
    end = round2(end + v);
    if (end < low) { low = end; lowDate = d; }
  }
  return { end, low, lowDate, count, overdue };
}

/** Échéances d'un mois entier, jour par jour, y compris celles déjà passées. */
export function monthCalendar<T extends Planned>(items: T[], month: Month): Map<Day, T[]> {
  const from = monthStart(month), to = monthEnd(month), out = new Map<Day, T[]>();
  for (const i of items) {
    if (!i.isActive) continue;
    const anchor = Number(i.startDate.slice(8));
    let d = i.nextDue;
    while (d > from) { const p = previousDue(d, i.frequency, anchor); if (p < i.startDate || p < from) break; d = p; }
    for (; d <= to; d = nextDue(d, i.frequency, anchor)) if (d >= from) out.set(d, [...(out.get(d) ?? []), i]);
  }
  return new Map([...out].sort((a, b) => a[0].localeCompare(b[0])));
}

/**
 * Solde à la fin de chaque mois. `living` : dépenses courantes d'un mois, hors échéances ; le mois
 * en cours n'en compte que les jours restants.
 */
export function yearForecast({ balance, items, today, living = 0, months = 12 }: { balance: number; items: (Planned & { euros: number })[]; today: Day; living?: number; months?: number }): { month: Month; amount: number }[] {
  const first = monthOf(today), until = monthEnd(addMonths(first, months - 1)), moves = new Map<Month, number>();
  for (const i of items) if (i.isActive) for (const d of pendingDates(i, today, until, today)) moves.set(monthOf(d), (moves.get(monthOf(d)) ?? 0) + (i.type === "income" ? i.euros : -i.euros));
  let total = balance;
  return Array.from({ length: months }, (_, k) => {
    const month = addMonths(first, k), end = monthEnd(month);
    total += (moves.get(month) ?? 0) - living * (k ? 1 : daysBetween(today, end) / Number(end.slice(8)));
    return { month, amount: round2(total) };
  });
}
